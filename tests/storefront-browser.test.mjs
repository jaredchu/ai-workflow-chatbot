import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';

function element() {
  const listeners = new Map();
  const children = [];
  return {
    children, hidden: false, value: '', dataset: {},
    addEventListener(type, callback) { listeners.set(type, callback); },
    fire(type, value) { return listeners.get(type)?.(value); },
    querySelectorAll() { return []; },
    append(...nodes) { children.push(...nodes); },
    replaceChildren() { children.length = 0; },
    focus() {},
  };
}

function browser(t, { notice = false } = {}) {
  const selectors = new Map();
  const before = new Map();
  const get = selector => {
    if (!selectors.has(selector)) selectors.set(selector, element());
    return selectors.get(selector);
  };
  function expose(name, value) {
    before.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  expose('document', {
    querySelector: get,
    querySelectorAll: () => [],
    getElementById: id => id === 'cart-items' || id === 'shop-notice' && !notice ? null : get('#' + id),
    createElement: () => element(),
  });
  expose('window', { addEventListener() {} });
  t.after(() => {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  return { get, expose };
}

test('cart confirmations from separate tabs queue reads and preserve the existing cart', async t => {
  const { expose } = browser(t);
  let stored = JSON.stringify({ 'LC-RIG-02': 1 });
  let locked = false;
  let queue = Promise.resolve();
  let readCount = 0;
  expose('navigator', { locks: {
    request(name, edit) {
      assert.equal(name, 'lantern-cove-cart-v1');
      const finished = queue.then(() => {
        locked = true;
        try { return edit(); } finally { locked = false; }
      });
      queue = finished.catch(() => {});
      return finished;
    },
  } });
  expose('localStorage', {
    getItem() {
      if (locked) readCount++;
      return stored;
    },
    setItem(key, value) {
      assert.equal(key, 'lantern-cove-cart-v1');
      assert.equal(locked, true);
      stored = value;
    },
  });
  const [tabA, tabB] = await Promise.all([import('../worker/public/shop.mjs?tab-a'), import('../worker/public/shop.mjs?tab-b')]);
  const adds = [tabA.addToCart('LC-BASS-01', 1), tabB.addToCart('LC-REEL-30', 2)];
  assert.equal(readCount, 0, 'both tabs queue before reading shared storage');
  assert.deepEqual(await Promise.all(adds), [true, true]);
  assert.deepEqual(JSON.parse(stored), { 'LC-BASS-01': 1, 'LC-RIG-02': 1, 'LC-REEL-30': 2 });
  assert.deepEqual(await Promise.all([tabA.addToCart('LC-BASS-01', 13), tabB.addToCart('LC-BASS-01', 1)]), [true, false]);
  assert.equal(JSON.parse(stored)['LC-BASS-01'], 14);
});

test('IndexedDB queues cart writes when Web Locks is unavailable', async t => {
  const { expose } = browser(t);
  let stored = '{}';
  let held = false;
  let queue = Promise.resolve();
  expose('navigator', {});
  expose('localStorage', {
    getItem: () => stored,
    setItem(_key, value) {
      assert.equal(held, true);
      stored = value;
    },
  });
  expose('indexedDB', {
    open(name, version) {
      assert.equal(name, 'lantern-cove-cart-v1');
      assert.equal(version, 1);
      const request = { result: {
        close() {},
        transaction(store, mode) {
          assert.equal(store, 'writes');
          assert.equal(mode, 'readwrite');
          return { objectStore: () => ({ get: () => {
            const gate = {};
            queue = queue.then(() => {
              held = true;
              try { gate.onsuccess(); } finally { held = false; }
            });
            return gate;
          } }) };
        },
      } };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  const [tabA, tabB] = await Promise.all([import('../worker/public/shop.mjs?idb-a'), import('../worker/public/shop.mjs?idb-b')]);
  assert.deepEqual(await Promise.all([tabA.addToCart('LC-BASS-01', 1), tabB.addToCart('LC-REEL-30', 2)]), [true, true]);
  assert.deepEqual(JSON.parse(stored), { 'LC-BASS-01': 1, 'LC-REEL-30': 2 });
});

test('Turnstile renders on New chat after navigation restores a conversation', async t => {
  const { get, expose } = browser(t);
  const conversationId = randomUUID();
  let snapshot = JSON.stringify({
    version: 1, phase: 'ready', pending: null, turns: [],
    conversation: { conversationId, expiresAt: Date.now() + 60_000, localExpiresAt: Date.now() + 60_000 },
  });
  let widgets = 0;
  window.sessionStorage = {
    getItem: () => snapshot,
    setItem: (_key, value) => { snapshot = value; },
  };
  window.turnstile = { render() { return ++widgets; } };
  expose('MutationObserver', class { observe() {} });
  expose('fetch', async function infoOnly(path) {
    assert.equal(path, '/api/info');
    return Response.json({ ready: true, provider: 'mock', knowledge: 'fixture', turnstileSiteKey: 'test-key' });
  });
  get('#guide').open = true;
  await import('../worker/public/app.mjs?restored-chat');
  assert.equal(JSON.parse(snapshot).conversation.conversationId, conversationId);
  assert.equal(widgets, 0, 'the restored conversation does not need a new token');
  get('#new-chat').fire('click');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(JSON.parse(snapshot).conversation, null);
  assert.equal(widgets, 1, 'the challenge appears before any message is submitted');
  assert.equal(get('#turnstile').hidden, false);
});
