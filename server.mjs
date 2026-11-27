import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createChat } from './src/chat.mjs';
import { ChatError } from './src/errors.mjs';
import { selectProvider } from './src/providers.mjs';

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/chat.mjs', ['chat.mjs', 'text/javascript; charset=utf-8']],
]);

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) {
    throw new ChatError(415, 'Send an application/json request.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 12000) throw new ChatError(413, 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new ChatError(400, 'Send a valid JSON object.');
  }
}

export function createApp(provider = selectProvider()) {
  const chat = createChat(provider.complete);
  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'");
    try {
      const path = new URL(request.url, 'http://localhost').pathname;
      if (request.method === 'GET' && path === '/api/info') {
        return json(response, 200, { provider: provider.name });
      }
      if (request.method === 'POST' && path === '/api/conversations') {
        return json(response, 201, chat.open());
      }
      if (request.method === 'POST' && path === '/api/chat') {
        return json(response, 200, await chat.send(await readJson(request)));
      }
      if (request.method === 'GET' && staticFiles.has(path)) {
        const [filename, type] = staticFiles.get(path);
        response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
        return response.end(await readFile(new URL(`./public/${filename}`, import.meta.url)));
      }
      return json(response, 404, { error: 'Not found.' });
    } catch (error) {
      if (error instanceof ChatError) return json(response, error.status, { error: error.message, retryable: error.retryable });
      return json(response, 500, { error: 'The chat could not process this request.', retryable: false });
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 4180);
  createApp().listen(port, '127.0.0.1', () => console.log(`Preview at http://127.0.0.1:${port}/`));
}
