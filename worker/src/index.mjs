import { domain } from '../domain/scope.mjs';
import { lanternCoveAdvisorEnabled, storeDomain } from '../domain/store.mjs';
import { appError, assertReady, errorResponse, json, limits, readSettings } from './config.mjs';
import { Conversation } from './conversation.mjs';
import { AbuseBudget, edgeClientKey, publicVisitorKey, reservePublicConversation, validateSiteOrigin, verifyTurnstile } from './abuse.mjs';

export { AbuseBudget, Conversation };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const turnFields = new Set(['conversationId', 'turnId', 'text']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (env.STOREFRONT_ORIGIN && url.hostname === env.STOREFRONT_REDIRECT_FROM) {
      const destination = new URL(env.STOREFRONT_ORIGIN);
      destination.pathname = url.pathname;
      destination.search = url.search;
      return Response.redirect(destination, 308);
    }
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found.', { status: 404 });
    }
    try {
      return await route(request, env, url.pathname);
    } catch (error) {
      return errorResponse(error);
    }
  },
};

async function route(request, env, pathname) {
  const settings = readSettings(env);
  if (pathname === '/api/info') {
    allow(request, 'GET');
    const assistant = lanternCoveAdvisorEnabled(env) ? storeDomain : domain;
    return json(200, {
      provider: settings.provider,
      knowledge: settings.knowledge,
      accessRequired: settings.accessRequired,
      turnstileSiteKey: settings.turnstileRequired ? env.TURNSTILE_SITE_KEY : undefined,
      ready: settings.issues.length === 0,
      issues: settings.issues,
      assistant: { name: assistant.name, tagline: assistant.tagline },
      samplePrompts: assistant.samplePrompts,
      maxTextChars: limits.maxTextChars,
    });
  }
  if (pathname === '/api/conversations') {
    allow(request, 'POST');
    await guard(request, env, settings);
    if (settings.turnstileRequired) {
      const { turnstileToken } = await readJson(request);
      await verifyTurnstile(request, env, turnstileToken);
    }
    if (settings.publicAccess) {
      const input = await readJson(request);
      if (Object.keys(input).length) throw appError(400, 'invalid_request', 'Send an empty JSON object to open a chat.');
      await reservePublicConversation(env, publicVisitorKey(request, env));
    }
    const conversationId = crypto.randomUUID();
    const response = await callConversation(env, conversationId, '/init', { ttlMs: settings.ttlMs });
    if (!response.ok) return response;
    const { expiresAt, serverTime } = await response.json();
    return json(201, { conversationId, expiresAt, serverTime });
  }
  if (pathname === '/api/chat') {
    allow(request, 'POST');
    await guard(request, env, settings);
    const { conversationId, turnId, text } = validateTurn(await readJson(request));
    const visitor = settings.publicAccess ? publicVisitorKey(request, env) : undefined;
    return callConversation(env, conversationId, '/turn', { turnId, text, visitor });
  }
  throw appError(404, 'not_found', 'Not found.');
}

function allow(request, method) {
  if (request.method !== method) throw appError(405, 'method_not_allowed', `Use ${method} for this route.`);
}

// Setup, access, and rate checks run before any storage, search, or model work.
async function guard(request, env, settings) {
  validateSiteOrigin(request);
  assertReady(settings);
  await checkRate(request, env);
  if (settings.accessRequired && !(await sameSecret(request.headers.get('x-access-code') ?? '', env.CHAT_ACCESS_CODE))) {
    throw appError(401, 'access_required', 'Enter the access code for this live demo.');
  }
}

async function checkRate(request, env) {
  if (env.RATE_LIMITER) {
    let outcome;
    try {
      outcome = await env.RATE_LIMITER.limit({ key: edgeClientKey(request) });
    } catch {
      throw appError(503, 'rate_limiter_unavailable', 'The chat is temporarily unavailable. Retry this message.', { retryable: true });
    }
    if (!outcome?.success) throw appError(429, 'rate_limited', 'Too many messages. Wait a minute and retry.', { retryable: true });
  }
}

async function sameSecret(supplied, expected) {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([supplied, String(expected)].map(value => crypto.subtle.digest('SHA-256', encoder.encode(value))));
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function readJson(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    throw appError(415, 'unsupported_media_type', 'Send an application/json request.');
  }
  const declared = Number(request.headers.get('content-length'));
  if (declared > limits.maxBodyBytes) throw appError(413, 'too_large', 'The request is too large.');
  const parts = [];
  let size = 0;
  if (request.body) {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limits.maxBodyBytes) {
        await reader.cancel().catch(() => {});
        throw appError(413, 'too_large', 'The request is too large.');
      }
      parts.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  try {
    const body = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object');
    return body;
  } catch {
    throw appError(400, 'invalid_json', 'Send a valid JSON object.');
  }
}

function validateTurn(body) {
  if (Object.keys(body).some(key => !turnFields.has(key))) {
    throw appError(400, 'invalid_request', 'Send only conversationId, turnId, and text.');
  }
  const { conversationId, turnId, text } = body;
  if (typeof conversationId !== 'string' || !uuid.test(conversationId)) {
    throw appError(400, 'invalid_request', 'Send a valid conversationId. Start a new chat.');
  }
  if (typeof turnId !== 'string' || !uuid.test(turnId)) throw appError(400, 'invalid_request', 'Send a valid turnId.');
  if (typeof text !== 'string' || !text.trim() || text.length > limits.maxTextChars) {
    throw appError(400, 'invalid_request', `Enter a message of 1 to ${limits.maxTextChars} characters.`);
  }
  return { conversationId: conversationId.toLowerCase(), turnId: turnId.toLowerCase(), text: text.trim() };
}

async function callConversation(env, conversationId, path, payload) {
  let response;
  try {
    const stub = env.CONVERSATIONS.get(env.CONVERSATIONS.idFromName(conversationId));
    response = await stub.fetch(`https://conversation${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw appError(503, 'storage_unavailable', 'Conversation storage is temporarily unavailable. Retry this message.', { retryable: true });
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw appError(502, 'storage_unavailable', 'Conversation storage returned an unreadable reply. Retry this message.', { retryable: true });
  }
  return json(response.status, body);
}
