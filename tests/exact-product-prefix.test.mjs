import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { storefrontCatalog } from '../worker/domain/store.mjs';
import { buildMarkdownPrefix } from '../worker/src/answer.mjs';
import { readSettings } from '../worker/src/config.mjs';
import { Conversation } from '../worker/src/index.mjs';

const catalog = storefrontCatalog('https://shop.example');
const pier = catalog.find(entry => entry.sku === 'LC-PIER-02');
const bass = catalog.find(entry => entry.sku === 'LC-BASS-01');
const rod = catalog.find(entry => entry.sku === 'LC-ROD-70');
const reel = catalog.find(entry => entry.sku === 'LC-REEL-30');
const line = catalog.find(entry => entry.sku === 'LC-LINE-20');
const shipping = catalog.find(entry => entry.policy === 'shipping');
const bundleFor = entry => buildMarkdownPrefix([entry], 'Public storefront product references');
const pierBundle = bundleFor(pier);
const bassBundle = bundleFor(bass);
const pierPrice = pierBundle.bySource.get(pier.key).quotes.find(quote => /\$119\.00/.test(quote.text));

async function setup(t, { enabled = true, complete, search } = {}) {
  const calls = { provider: [], search: [] };
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    calls.provider.push(body);
    const draft = complete?.(body);
    assert.ok(draft, 'Unexpected model call');
    return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] });
  });
  const env = {
    STOREFRONT: 'true', STOREFRONT_ORIGIN: 'https://shop.example', CHAT_ACCESS_MODE: 'public',
    CHAT_PROVIDER: 'deepseek', CHAT_MODEL: 'example-model', DEEPSEEK_API_KEY: 'example-key',
    KNOWLEDGE_SOURCE: 'markdown-prefix', CHAT_PRODUCT_MARKDOWN_PREFIX: String(enabled), CONVERSATIONS: {},
    SUPPORT_SEARCH: { async search(request) {
      calls.search.push(request);
      const entries = search?.(request);
      assert.ok(entries, 'Unexpected AI Search call');
      return { chunks: entries.map(entry => ({ id: entry.key, item: { key: entry.key }, text: entry.markdown })) };
    } },
    UPSTREAM_BUDGET: { idFromName: name => name, get: () => ({ fetch: async () => new Response(null, { status: 204 }) }) },
    RATE_LIMITER: { limit: async () => ({ success: true }) },
  };
  const open = async (savedState) => {
    let state = structuredClone(savedState);
    const storage = {
      get: async () => structuredClone(state),
      put: async (key, value) => { state = structuredClone(value); },
      setAlarm: async () => {},
    };
    const actor = new Conversation({ storage, blockConcurrencyWhile: callback => callback() }, env);
    const post = (path, body) => actor.fetch(new Request('https://conversation/' + path, {
      method: 'POST', body: JSON.stringify(body),
    }));
    if (!savedState) assert.equal((await post('init', { ttlMs: 60_000 })).status, 201);
    const ask = async (text, turnId = randomUUID()) => {
      const response = await post('turn', { text, turnId });
      const result = await response.json();
      assert.equal(response.status, 200, JSON.stringify(result));
      return result;
    };
    return Object.assign(ask, { snapshot: () => structuredClone(state) });
  };
  return { open, env, ...calls };
}

test('ambiguous singular stock asks which product and keeps the question for a named reply', async t => {
  const app = await setup(t, { search: () => [rod] });
  const ask = await app.open();
  const clarify = await ask('Is the rod in stock?');
  assert.equal(clarify.status, 'clarify');
  assert.match(clarify.reply, /Which product/i);
  assert.deepEqual(clarify.sources, []);
  assert.equal(clarify.cartActions, undefined);
  assert.equal((await ask('Thanks.')).status, 'casual');
  const stock = await ask(rod.title);
  assert.match(stock.reply, /is in stock/);
  assert.deepEqual(stock.sources.map(source => source.url), [rod.path]);
  assert.equal(app.search.length, 0);
  const followUp = await ask('Is the rod in stock?');
  assert.equal(followUp.status, 'answered');
  assert.deepEqual(followUp.sources.map(source => source.url), [rod.path]);
  assert.equal(app.search.length, 1);
  assert.equal(app.provider.length, 0);
});

test('singular stock questions use the declared product type and cited context', async t => {
  const app = await setup(t, { search: ({ messages }) => messages.at(-1).content.startsWith(reel.title) ? [reel] : [line] });
  for (const question of ['Is a rod in stock?', 'Is any rod in stock?']) {
    const reply = await (await app.open())(question);
    assert.equal(reply.status, 'clarify');
    assert.match(reply.reply, new RegExp(rod.title));
    assert.doesNotMatch(reply.reply, /reel/i);
  }
  const reelStock = await (await app.open())('Is the reel in stock?');
  assert.equal(reelStock.status, 'answered');
  assert.deepEqual(reelStock.sources.map(source => source.url), [reel.path]);
  const ask = await app.open();
  assert.equal((await ask(`How much does ${line.sku} cost?`)).status, 'answered');
  const lineStock = await ask('Is this line in stock?');
  assert.equal(lineStock.status, 'answered');
  assert.deepEqual(lineStock.sources.map(source => source.url), [line.path]);
  assert.equal(app.search.length, 2);
});

test('an intervening policy, cart, or buying preference turn clears the pending stock question', async t => {
  const shippingBundle = buildMarkdownPrefix(catalog.filter(entry => entry.policy), 'Public shop policy references');
  const shippingQuote = shippingBundle.bySource.get(shipping.key).quotes.find(quote => /\$6\.95/.test(quote.text));
  const app = await setup(t, { complete({ messages }) {
    const chosen = messages[1].content === pierBundle.markdown ? pierPrice : shippingQuote;
    return { quotes: [chosen.id] };
  } });
  for (const [intervening, status] of [['How much does standard shipping cost?', 'answered'],
    [`Add ${pier.sku} to my cart.`, 'cart_confirmation'], ['My budget is $25', 'casual']]) {
    const ask = await app.open();
    assert.equal((await ask('Is the rod in stock?')).status, 'clarify');
    const response = await ask(intervening);
    assert.equal(response.status, status);
    if (status === 'casual') assert.match(response.reply, /current shopping request/);
    const overview = await ask(pier.sku);
    assert.equal(overview.status, 'answered');
    assert.match(overview.reply, /\$119\.00/);
    assert.deepEqual(overview.sources.map(source => source.url), [pier.path]);
    if (status === 'casual') {
      const recommendation = await ask('What is the cheapest rod?');
      assert.equal(recommendation.status, 'fallback');
      assert.match(recommendation.reply, /budget/i);
    }
  }
  assert.equal(app.search.length, 0);
});

test('a saved preference acknowledgement discards stale product choices when the chat resumes', async t => {
  const app = await setup(t, { complete: () => ({ quotes: [pierPrice.id] }) });
  const ask = await app.open();
  assert.equal((await ask('Is the rod in stock?')).status, 'clarify');
  const { attribute, products } = ask.snapshot().shopper;
  assert.match((await ask('My budget is $25')).reply, /current shopping request/);
  assert.equal((await ask('Thanks.')).status, 'casual');
  const saved = ask.snapshot();
  saved.shopper = { ...saved.shopper, attribute, products };
  const resume = await app.open(saved);
  const overview = await resume(pier.sku);
  assert.match(overview.reply, /\$119\.00/);
  assert.deepEqual(overview.sources.map(source => source.url), [pier.path]);
  assert.equal(resume.snapshot().shopper.facts.budget, 2500);
});

test('exact price, stock, and package lookups cite one product without search or generation', async t => {
  const app = await setup(t);
  const ask = await app.open();
  const turn = randomUUID();
  const price = await ask('How much does lc-pier-02 cost?', turn);
  assert.equal(price.status, 'answered');
  assert.match(price.reply, /\$119\.00/);
  assert.deepEqual(price.sources.map(source => source.url), [pier.path]);
  assert.deepEqual(price.cartActions, [{ sku: pier.sku, quantity: 1 }]);
  assert.equal((await ask('How much does lc-pier-02 cost?', turn)).replayed, true);
  const cart = await ask('Add two of it to my cart.');
  assert.equal(cart.status, 'cart_confirmation');
  assert.deepEqual(cart.cartActions, [{ sku: pier.sku, quantity: 2 }]);
  const included = await (await app.open())(`What does the ${bass.title} come with?`);
  assert.match(included.reply, /100 yd of 8 lb monofilament/);
  assert.deepEqual(included.sources.map(source => source.url), [bass.path]);
  assert.equal((await (await app.open())(`Is ${pier.sku} in stock?`)).status, 'answered');
  assert.equal(app.search.length, 0);
  assert.equal(app.provider.length, 0);
});

test('exact specifications reuse a product prefix and exclude the previous item after switching', async t => {
  const app = await setup(t, { complete({ messages }) {
    const isPier = messages.at(-1).content.includes(pier.sku);
    const bundle = isPier ? pierBundle : bassBundle;
    const quote = bundle.bySource.get(isPier ? pier.key : bass.key).quotes.find(item => item.text.startsWith('Rod:'));
    return { answer: quote.text, quotes: [quote.id] };
  } });
  const ask = await app.open();
  const bySku = await ask(`What are the specs for ${pier.sku}?`);
  const byName = await ask(`What are the specs for the ${bass.title}?`);
  const repeat = await ask(`What are the specs for the ${pier.title}?`);
  assert.deepEqual(bySku.sources.map(source => source.url), [pier.path]);
  assert.deepEqual(byName.sources.map(source => source.url), [bass.path]);
  assert.deepEqual(repeat.sources.map(source => source.url), [pier.path]);
  const [first, switched, repeated] = app.provider.map(call => call.messages);
  assert.deepEqual(first.slice(0, 2), repeated.slice(0, 2));
  assert.equal(first[1].content, pierBundle.markdown);
  assert.equal(switched[1].content, bassBundle.markdown);
  assert.equal(switched.length, 3);
  assert.ok(switched.every(message => !message.content.includes(pier.title) && !message.content.includes(pier.sku)));
  assert.match(bySku.reply, /8 ft/);
  assert.equal(app.search.length, 0);
});

test('a canonical name or SKU on its own can ask for a product overview', async t => {
  const app = await setup(t, { complete: () => ({ quotes: [pierPrice.id] }) });
  for (const text of [pier.sku, `Tell me about the ${pier.title}.`]) {
    const result = await (await app.open())(text);
    assert.equal(result.status, 'answered');
    assert.deepEqual(result.sources.map(source => source.url), [pier.path]);
  }
  assert.equal(app.search.length, 0);
});

test('exact specification lookup falls back to search when its quote selection cannot ground an answer', async t => {
  for (const [name, quotes] of [['unknown ID', ['Q9999']], ['wrong section', [pierPrice.id]], ['empty selection', []]]) {
    await t.test(name, async sub => {
      const app = await setup(sub, {
        complete({ messages }) {
          return messages[1].content.startsWith('# Public storefront product references')
            ? { quotes }
            : { quotes: ['Q1'] };
        },
        search: () => [pier],
      });
      const result = await (await app.open())(`What are the specs for ${pier.sku}?`);
      assert.equal(result.status, 'answered');
      assert.deepEqual(result.sources.map(source => source.url), [pier.path]);
      assert.equal(app.search.length, 1);
      assert.equal(app.provider.length, 2);
    });
  }
});

test('an allowed quote does not let an overview use another product’s price or name', async t => {
  const app = await setup(t, { complete: () => ({ answer: `${bass.title} costs $64.00.`, quotes: [pierPrice.id] }) });
  const result = await (await app.open())(pier.sku);
  assert.equal(result.reply, pierPrice.text);
  assert.deepEqual(result.sources.map(source => source.url), [pier.path]);
  assert.equal(app.search.length, 0);
});

test('unknown SKUs, ambiguous stock, flag-off, and compound lookups keep their existing boundaries', async t => {
  const app = await setup(t, {
    enabled: false,
    complete: () => ({ quotes: ['Q1'] }),
    search: ({ messages }) => messages.at(-1).content.startsWith('Shipping.') ? [shipping] : [pier],
  });
  assert.equal((await (await app.open())('Is the rod in stock?')).status, 'clarify');
  const missing = await (await app.open())('What is the price of LC-UNKNOWN-00?');
  assert.deepEqual(missing.sources, []);
  assert.equal(app.search.length, 0);
  await (await app.open())(`How much does ${pier.sku} cost?`);
  assert.equal(app.search.length, 1);
  app.env.CHAT_PRODUCT_MARKDOWN_PREFIX = 'true';
  const compound = await (await app.open())(`How much does ${pier.title} cost, and what is your shipping fee?`);
  assert.ok(compound.sources.some(source => source.url === '/shipping/'));
  assert.ok(compound.sources.some(source => source.url === pier.path));
  assert.equal(app.search.length, 3);
  assert.equal(readSettings({ ...app.env, KNOWLEDGE_SOURCE: 'ai-search' }).productMarkdownPrefix, false);
});
