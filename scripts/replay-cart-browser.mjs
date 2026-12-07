import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chatSessionKey } from '../worker/public/chat-session.mjs';

const [baseUrl, chrome, scratch] = process.argv.slice(2);
assert.ok(baseUrl && chrome && scratch,
  'Usage: node scripts/replay-cart-browser.mjs http://127.0.0.1:PORT CHROME SCRATCH');
const origin = new URL(baseUrl);
assert.equal(origin.hostname, '127.0.0.1');
assert.equal(origin.protocol, 'http:');
assert.equal(origin.href, origin.origin + '/');

const info = await fetch(new URL('/api/info', origin), { signal: AbortSignal.timeout(3000) });
assert.ok(info.ok, 'The local Worker did not answer /api/info');
const { ready, provider, knowledge } = await info.json();
assert.deepEqual({ ready, provider, knowledge }, {
  ready: true, provider: 'mock', knowledge: 'fixture',
});

async function waitFor(label, read) {
  const deadline = Date.now() + 12000;
  do {
    const result = await read();
    if (result) return result;
    await delay(100);
  } while (Date.now() < deadline);
  throw new Error('Timed out waiting for ' + label);
}

function waitForDocument(label, read) {
  return waitFor(label, async () => {
    try {
      return await read();
    } catch (error) {
      const contextChanged = /^(Execution context was destroyed|Cannot find (?:context with specified id|default execution context))\.?$/;
      if (error.cause?.code === -32000 && contextChanged.test(error.message)) return false;
      throw error;
    }
  });
}

function connect(socket) {
  let sequence = 0;
  const requests = new Map();
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const entry = requests.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    requests.delete(id);
    if (error) entry.reject(new Error(error.message, { cause: error }));
    else entry.resolve(result);
  });
  socket.addEventListener('close', () => {
    for (const entry of requests.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Chrome closed its DevTools connection'));
    }
    requests.clear();
  });
  return (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      requests.delete(id);
      reject(new Error('Chrome did not respond to ' + method));
    }, 3000);
    requests.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

const profile = await mkdtemp(join(resolve(scratch), 'cart-chrome-'));
const chromeProcess = spawn(chrome, [
  '--headless', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore' });
const stopped = once(chromeProcess, 'close');
stopped.catch(() => {});
let socket;

async function replay() {
  const portFile = join(profile, 'DevToolsActivePort');
  const port = await waitFor('the fresh Chrome profile', async () => {
    if (chromeProcess.exitCode !== null) throw new Error('Chrome exited before opening DevTools');
    if (!await stat(portFile).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    })) return false;
    return (await readFile(portFile, 'utf8')).split('\n')[0];
  });
  assert.match(port, /^\d+$/);
  const targetList = await fetch('http://127.0.0.1:' + port + '/json/list', {
    signal: AbortSignal.timeout(3000),
  });
  assert.ok(targetList.ok);
  const page = (await targetList.json()).find(target => target.type === 'page' && target.url === 'about:blank');
  assert.ok(page, 'Expected a blank page in the new Chrome profile');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await once(socket, 'open', { signal: AbortSignal.timeout(3000) });
  const call = connect(socket);

  async function evaluate(fn, ...args) {
    const { result, exceptionDetails } = await call('Runtime.evaluate', {
      expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
      returnByValue: true,
      userGesture: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  const cartUrl = new URL('/cart/', origin).href;
  const product = 'Bank Bass Spinning Kit';
  const sku = 'LC-BASS-01';
  const prompt = 'Add two Bank Bass kits to my cart';
  const click = selector => evaluate(selector => {
    const button = document.querySelector(selector);
    if (!button || button.disabled || !button.getClientRects().length) {
      throw new Error('Cannot click ' + selector);
    }
    button.click();
  }, selector);
  const readCart = () => evaluate(() => ({
    count: Number(document.querySelector('[data-cart-count]')?.textContent),
    lines: Array.from(document.querySelectorAll('#cart-items .cart-row'), row => ({
      sku: row.querySelector('[data-cart-sku]').dataset.cartSku,
      quantity: row.querySelector('[data-cart-sku]').valueAsNumber,
      product: row.querySelector('a').textContent,
    })),
  }));

  await call('Page.navigate', { url: cartUrl });
  await waitForDocument('the empty cart page and mock guide', () => evaluate(url =>
    location.href === url && document.querySelector('#provider')?.textContent.includes('Mock replies')
      && document.querySelector('#cart-items')?.textContent.includes('Your cart is empty.'), cartUrl));
  assert.deepEqual(await readCart(), { count: 0, lines: [] });
  await click('header [data-guide]');
  assert.equal(await evaluate(() => document.querySelector('#guide').open), true);
  await evaluate(() => document.querySelector('#message').focus());
  await call('Input.insertText', { text: prompt });
  await click('#send');

  const offer = await waitFor('a visible cart proposal', () => evaluate(() =>
    document.querySelector('#guide[open] .assistant-add')?.textContent));
  assert.equal(offer, 'Add 2 × ' + product);
  const cartActions = await evaluate(key =>
    JSON.parse(sessionStorage.getItem(key)).turns.at(-1).result.cartActions, chatSessionKey);
  assert.deepEqual(cartActions, [{ sku, quantity: 2 }]);
  assert.deepEqual(await readCart(), { count: 0, lines: [] });

  const expected = { count: 2, lines: [{ sku, quantity: 2, product }] };
  await click('#guide .assistant-add');
  await waitFor('confirmation to render', () => evaluate(() =>
    document.querySelector('#guide .assistant-add')?.textContent === 'Added to cart'));
  await click('[data-guide-close]');
  assert.deepEqual(await readCart(), expected);

  const oldDocument = await evaluate(() => performance.timeOrigin);
  await call('Page.reload');
  await waitForDocument('a fresh cart document', () => evaluate((time, url) =>
    performance.timeOrigin > time && location.href === url
      && document.querySelector('#provider')?.textContent.includes('Mock replies')
      && Boolean(document.querySelector('#cart-items')?.firstElementChild), oldDocument, cartUrl));
  assert.deepEqual(await readCart(), expected);
  await click('header [data-guide]');
  await waitFor('the saved reply in the reopened guide', () => evaluate(name =>
    document.querySelector('#guide[open] #messages')?.textContent
      .includes('Previous offer for 2 × ' + name), product));
  assert.equal(await evaluate(() => document.querySelectorAll('#guide .assistant-add').length), 0);
  await click('[data-guide-close]');
  assert.deepEqual(await readCart(), expected);

  return {
    proposal: { sku, quantity: 2 }, beforeConfirmation: 0,
    afterConfirmation: expected.count, afterReload: expected.count,
    savedOffer: 'read-only', cartLines: expected.lines.length,
  };
}

async function closeBrowser() {
  try {
    socket?.close();
  } finally {
    chromeProcess.kill();
    const cleanExit = await Promise.race([stopped.then(() => true), delay(3000, false, { ref: false })]);
    if (!cleanExit) {
      chromeProcess.kill('SIGKILL');
      await stopped;
    }
  }
}

const signalExitCodes = { SIGINT: 130, SIGTERM: 143 };
const cancellation = Promise.withResolvers();
let cancelledStatus;
function cancel(signal) {
  cancelledStatus ??= signalExitCodes[signal];
  cancellation.resolve();
}

for (const signal of Object.keys(signalExitCodes)) process.on(signal, cancel);
let result;
try {
  result = await Promise.race([replay(), cancellation.promise]);
} finally {
  try {
    await closeBrowser();
  } catch (error) {
    if (cancelledStatus === undefined) throw error;
    console.error('Chrome cleanup failed:', error);
  } finally {
    for (const signal of Object.keys(signalExitCodes)) process.off(signal, cancel);
    if (cancelledStatus !== undefined) process.exit(cancelledStatus);
  }
}
console.log(JSON.stringify(result));
