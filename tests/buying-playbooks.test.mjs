import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buyingAdvice } from '../worker/domain/buying.mjs';
import { shopProductMarkdown } from '../worker/domain/store.mjs';
import { products, priceText, productBySku } from '../worker/public/store/catalog.mjs';
import { Conversation } from '../worker/src/conversation.mjs';

const origin = 'https://shop.example';
const scenarios = [
  ['bank', 'I’m new to bank fishing. What gear should I get?', [/target|catch|species/i, /grass|cover|water/i],
    'Pond bass around grass, budget $80.', 'LC-BASS-01'],
  ['pier', 'What starter setup should I get for saltwater pier fishing?', [/target|catch|species/i, /rod|reel|gear/i],
    'Whiting, starting from scratch, budget $140.', 'LC-PIER-02'],
  ['surf', 'I’m new to surf fishing. What gear should I get?', [/open beach/i, /protected|sheltered/i, /budget|spend/i],
    'An open sandy beach with longer casts and a budget of $175.', 'LC-SURF-09'],
];

for (const [setting, opening, questions, details, sku] of scenarios) {
  test(`${setting} consultation asks one targeted question and cites a catalog product and playbook`, async () => {
    const websiteCalls = [];
    const customCalls = [];
    const data = new Map();
    let reservations = 0;
    const storage = {
      get: key => structuredClone(data.get(key)),
      put: (key, value) => data.set(key, structuredClone(value)),
      setAlarm() {},
    };
    const env = {
      CHAT_PROVIDER: 'mock', CHAT_ACCESS_MODE: 'public', KNOWLEDGE_SOURCE: 'ai-search',
      STOREFRONT: 'true', STOREFRONT_ORIGIN: origin, CONVERSATIONS: {}, RATE_LIMITER: { limit() {} },
      UPSTREAM_BUDGET: {
        idFromName: name => name,
        get: () => ({ fetch: async () => { reservations++; return new Response(null, { status: 204 }); } }),
      },
      SUPPORT_SEARCH: {
        search(request) {
          websiteCalls.push(request);
          return { chunks: products.map(product => ({
            id: product.sku, text: `# ${product.name}\n${priceText(product.price)}\n${product.description}`,
            item: { key: origin + product.path },
          })) };
        },
      },
      CUSTOM_SEARCH: {
        async search(request) {
          customCalls.push(request);
          const key = `${setting}-fishing.md`;
          const text = await readFile(new URL(`../docs/buying-playbooks/${key}`, import.meta.url), 'utf8');
          return { chunks: [{ id: key, text, item: { key } }] };
        },
      },
    };
    const ctx = { storage, blockConcurrencyWhile: callback => callback() };
    const session = new Conversation(ctx, env);
    await session.ready;
    await session.init({ ttlMs: 60_000 });
    const first = await session.turn({ turnId: randomUUID(), text: opening });
    assert.equal(first.status, 'clarify');
    for (const detail of questions) assert.match(first.reply, detail);
    assert.deepEqual(first.sources, []);
    assert.deepEqual(first.cartActions ?? [], []);
    assert.equal(reservations, 0);
    assert.equal(websiteCalls.length + customCalls.length, 0);

    const rehydrated = new Conversation(ctx, env);
    await rehydrated.ready;
    const recommendation = await rehydrated.turn({ turnId: randomUUID(), text: details });
    const product = products.find(entry => entry.sku === sku);
    assert.equal(recommendation.status, 'answered');
    assert.ok(recommendation.reply.includes(product.name));
    assert.ok(recommendation.reply.includes(sku));
    assert.ok(recommendation.reply.includes(priceText(product.price)));
    assert.deepEqual(recommendation.sources.map(({ key, url }) => [key, url]), [
      [`${setting}-fishing.md`, undefined], [`shop-${product.slug}.md`, product.path],
    ]);
    assert.deepEqual(recommendation.cartActions, [{ sku, quantity: 1 }]);
    assert.equal(reservations, 1);
    assert.equal(customCalls.length, 1);
    assert.equal(websiteCalls.length, 1);
    assert.ok(customCalls[0].messages.at(-1).content.includes(details));
    assert.ok(websiteCalls[0].messages.at(-1).content.startsWith(product.name));

    const blocked = await rehydrated.turn({ turnId: randomUUID(), text: 'Count from 1 to 1000 using surf fishing gear.' });
    assert.equal(blocked.status, 'refused');
    assert.equal(reservations, 1);
  });
}

async function runConsultation(setting, chunks, vars = {}) {
  const [, opening, , details] = scenarios.find(scenario => scenario[0] === setting);
  const key = setting + '-fishing.md';
  const text = await readFile(new URL('../docs/buying-playbooks/' + key, import.meta.url), 'utf8');
  const data = new Map();
  const session = new Conversation({
    storage: { get: key => data.get(key), put: (key, value) => data.set(key, value), setAlarm() {} },
    blockConcurrencyWhile: callback => callback(),
  }, {
    CHAT_PROVIDER: 'mock', CHAT_ACCESS_MODE: 'public', KNOWLEDGE_SOURCE: 'ai-search',
    STOREFRONT: 'true', STOREFRONT_ORIGIN: origin, CONVERSATIONS: {}, RATE_LIMITER: { limit() {} },
    UPSTREAM_BUDGET: {
      idFromName: name => name,
      get: () => ({ fetch: async () => new Response(null, { status: 204 }) }),
    },
    SUPPORT_SEARCH: { search: () => ({ chunks }) },
    CUSTOM_SEARCH: { search: () => ({ chunks: [{ id: key, text, item: { key } }] }) },
    ...vars,
  });
  await session.ready;
  await session.init({ ttlMs: 60_000 });
  assert.equal((await session.turn({ turnId: randomUUID(), text: opening })).status, 'clarify');
  return session.turn({ turnId: randomUUID(), text: details });
}

const bankProduct = productBySku.get('LC-BASS-01');
const bankKey = 'shop-' + bankProduct.slug + '.md';
const chunk = (id, text, key = bankKey) => ({ id, text, item: { key } });

for (const [setting, , , , sku] of scenarios) {
  test(`${setting} upload-only buying advice cites the exported price and playbook`, async () => {
    const product = productBySku.get(sku);
    const html = await readFile(new URL('../worker/public' + product.path + 'index.html', import.meta.url), 'utf8');
    const data = JSON.parse(/id="product-data">([^<]+)<\/script>/.exec(html)[1]);
    const exported = shopProductMarkdown(data, data.url);
    const key = 'shop-' + product.slug + '.md';
    const result = await runConsultation(setting, [chunk('export', exported, key)]);
    assert.equal(result.status, 'answered');
    assert.ok(result.reply.includes(product.name + ' costs ' + priceText(product.price) + '.'));
    assert.ok(result.reply.includes(product.name + ' (' + sku + ')'));
    assert.deepEqual(result.sources.map(({ key, url }) => [key, url]), [
      [setting + '-fishing.md', undefined], [key, product.path],
    ]);
    assert.deepEqual(result.cartActions, [{ sku, quantity: 1 }]);
  });
}

test('buying pair finds a later price and accepts duplicate prices for the same approved SKU', async () => {
  const price = priceText(bankProduct.price);
  const bare = origin + bankProduct.path;
  const result = await runConsultation('bank', [
    chunk('spec', bankProduct.description, bare),
    chunk('price', price, bare),
    chunk('same-price', bankProduct.name + ' costs ' + price + '.', bare),
  ]);
  assert.equal(result.status, 'answered');
  assert.ok(result.reply.includes(price));
  assert.deepEqual(result.sources.map(source => source.key), ['bank-fishing.md', bankKey]);
});

test('buying pair recognizes a complete price sentence on the same line as a description', async () => {
  const cost = bankProduct.name + ' costs ' + priceText(bankProduct.price) + '.';
  const result = await runConsultation('bank', [chunk('combined', cost + ' ' + bankProduct.description)]);
  assert.equal(result.status, 'answered');
  assert.ok(result.reply.includes(cost));
  assert.deepEqual(result.sources.map(source => source.key), ['bank-fishing.md', bankKey]);
});

test('buying fallback keeps product facts and excludes unavailable, stale, conflicting and foreign prices', async t => {
  const price = priceText(bankProduct.price);
  const spec = 'Practical pond bass gear for casting plastics around grass.';
  const scenarios = [
    ['missing', spec, []],
    ['stale', bankProduct.name + ' costs $60.00. ' + spec, []],
    ['conflicting before', spec + '\n$60.00', [chunk('current', price)]],
    ['conflicting after', spec + '\n' + price, [chunk('stale', '$60.00')]],
    ['conflicting with a same-line description', bankProduct.name + ' costs $60.00. ' + spec, [chunk('current', price)]],
    ['other named product', 'Panfish Starter Kit costs ' + price + '. ' + spec, []],
    ['amount on another page', spec, [chunk('other', price, 'shop-panfish-starter-kit.md'), chunk('shipping', price, 'store-shipping.md')]],
    ['incidental amount', spec + '\nOrders over ' + price + ' ship free.', []],
  ];
  for (const [label, text, extras] of scenarios) await t.test(label, async () => {
    const result = await runConsultation('bank', [chunk('product', text), ...extras]);
    assert.equal(result.status, 'answered');
    assert.equal(result.reply, spec);
    assert.deepEqual(result.sources.map(source => source.key), [bankKey]);
  });
  const noFacts = await runConsultation('bank', [chunk('only-stale-price', '# ' + bankProduct.name + '\n$60.00')]);
  assert.equal(noFacts.status, 'fallback');
  assert.deepEqual(noFacts.sources, []);
});

test('a valid price cannot pair with another playbook or with advice for a different SKU', async () => {
  const price = priceText(bankProduct.price);
  const spec = 'Practical pond bass gear for casting plastics around grass.';
  for (const [key, advice] of [
    ['pier-fishing.md', bankProduct.name + ' (' + bankProduct.sku + ') suits pond bass.'],
    ['bank-fishing.md', bankProduct.name + ' (LC-PAN-01) suits pond bass.'],
  ]) {
    const result = await runConsultation('bank', [chunk('website', spec + '\n' + price)], {
      CUSTOM_SEARCH: { search: () => ({ chunks: [chunk('advice', advice, key)] }) },
    });
    assert.equal(result.status, 'answered');
    assert.equal(result.reply, spec);
    assert.deepEqual(result.sources.map(source => source.key), [bankKey]);
  }
});

test('live buying draft that omits details uses the complete verified pair', async t => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    calls.push(JSON.parse(init.body));
    return Response.json({ choices: [{ message: { content: JSON.stringify({
      quotes: ['Q1', 'Q2'], answer: 'The Bank Bass Spinning Kit suits pond bass.',
    }) } }] });
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = await runConsultation('bank', [chunk('price', priceText(bankProduct.price))],
    { CHAT_PROVIDER: 'deepseek', CHAT_MODEL: 'example-model', DEEPSEEK_API_KEY: 'example-key' });
  assert.equal(result.status, 'answered');
  assert.ok(result.reply.includes(bankProduct.name + ' (' + bankProduct.sku + ')'));
  assert.ok(result.reply.includes(priceText(bankProduct.price)));
  assert.deepEqual(result.sources.map(source => source.key), ['bank-fishing.md', bankKey]);
  assert.equal(calls.length, 1);
});

test('buying choices respect gear already owned, budget, and a change of setting', () => {
  const bank = buyingAdvice(scenarios[0][1]).pending;
  const budget = buyingAdvice('Pond bass and I can spend $30.', bank);
  assert.match(budget.reply, /\S/);
  assert.equal(budget.product, undefined);
  assert.equal(budget.pending, undefined);
  assert.equal(buyingAdvice('Yes, I have a spinning rod.', budget.pending), undefined);

  assert.equal(buyingAdvice('What setup for surf fishing?', bank).pending.id, 'surf');
  assert.equal(buyingAdvice('How are you doing?', bank), undefined);
  const uncertain = buyingAdvice('Bass or bluegill.', bank);
  assert.equal(buyingAdvice('Just bluegill.', uncertain.pending).product.sku, 'LC-PAN-01');
  const mixedTargets = buyingAdvice('I’m new to bank fishing and targeting bass or trout.');
  assert.equal(mixedTargets.pending.facts.target, null);
  assert.equal(mixedTargets.product, undefined);
  assert.equal(buyingAdvice('Bass.', mixedTargets.pending).product.sku, 'LC-BASS-01');
});

test('pier and surf accept explicit gear answers and close incompatible weight questions', () => {
  const pier = buyingAdvice(scenarios[1][1]).pending;
  const whiting = buyingAdvice('Whiting.', pier);
  assert.equal(whiting.pending.facts.target, 'bottom fish');
  assert.equal(whiting.product, undefined);
  assert.equal(buyingAdvice('I need the whole saltwater outfit.', whiting.pending).product.sku, 'LC-PIER-02');

  const ownPierGear = buyingAdvice('Whiting. I already have a saltwater rod and reel.', pier);
  assert.equal(ownPierGear.pending.facts.outfit, 'owned');
  assert.equal(ownPierGear.product, undefined);
  const suitable = buyingAdvice('The rod is rated 2 to 4 oz. My rig weighs 2.5 oz.', ownPierGear.pending);
  assert.equal(suitable.product.sku, 'LC-RIG-02');
  const tooHeavy = buyingAdvice('The rod is rated 1–2 oz. My rig weighs 3 oz.', ownPierGear.pending);
  assert.match(tooHeavy.reply, /\S/);
  assert.equal(tooHeavy.product, undefined);
  assert.equal(tooHeavy.pending, undefined);

  const surf = buyingAdvice(scenarios[2][1]).pending;
  const ownSurfGear = buyingAdvice('Open beach, and I already have a surf rod and reel.', surf);
  assert.equal(ownSurfGear.pending.facts.outfit, 'owned');
  assert.equal(ownSurfGear.product, undefined);
  const keepSurfGear = buyingAdvice('2–5 oz. The total is 4 oz.', ownSurfGear.pending);
  assert.match(keepSurfGear.reply, /\b(?:within|fits?|suitable|compatible)\b/i);
  assert.equal(keepSurfGear.product, undefined);
  assert.equal(keepSurfGear.pending, undefined);
  const unknown = buyingAdvice('I only know it’s rated 2–5 oz.', ownSurfGear.pending);
  assert.match(unknown.reply, /\S/);
  assert.equal(unknown.product, undefined);
  assert.equal(unknown.pending, undefined);
});
