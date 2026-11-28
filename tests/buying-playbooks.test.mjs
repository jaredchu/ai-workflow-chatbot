import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buyingAdvice } from '../worker/domain/buying.mjs';
import { products, priceText } from '../worker/public/store/catalog.mjs';
import { Conversation } from '../worker/src/conversation.mjs';

const origin = 'https://shop.example';
const scenarios = [
  ['bank', 'I’m new to bank fishing. What gear should I get?', /targeting.*grass/i,
    'Pond bass around grass, budget $80.', 'LC-BASS-01'],
  ['pier', 'What starter setup should I get for saltwater pier fishing?', /targeting.*rod and reel/i,
    'Whiting, starting from scratch, budget $140.', 'LC-PIER-02'],
  ['surf', 'I’m new to surf fishing. What gear should I get?', /open beach.*protected.*budget/i,
    'An open sandy beach with longer casts and a budget of $175.', 'LC-SURF-09'],
];

for (const [setting, opening, question, details, sku] of scenarios) {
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
    assert.match(first.reply, question);
    assert.deepEqual(first.sources, []);
    assert.equal(reservations, 0);
    assert.equal(websiteCalls.length + customCalls.length, 0);

    const rehydrated = new Conversation(ctx, env);
    await rehydrated.ready;
    const recommendation = await rehydrated.turn({ turnId: randomUUID(), text: details });
    const product = products.find(entry => entry.sku === sku);
    assert.equal(recommendation.status, 'answered');
    assert.ok(recommendation.reply.includes(product.name));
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

test('buying choices respect gear already owned, budget, and a change of setting', () => {
  const bank = buyingAdvice(scenarios[0][1]).pending;
  const budget = buyingAdvice('Pond bass and I can spend $40.', bank);
  assert.match(budget.reply, /within your budget/);
  assert.doesNotMatch(budget.reply, /\?/);
  assert.equal(budget.pending, undefined);
  assert.equal(buyingAdvice('Yes, I have a spinning rod.', budget.pending), undefined);

  assert.equal(buyingAdvice('What setup for surf fishing?', bank).pending.id, 'surf');
  assert.equal(buyingAdvice('How are you doing?', bank), undefined);
  const uncertain = buyingAdvice('Bass or bluegill.', bank);
  assert.equal(buyingAdvice('Just bluegill.', uncertain.pending).product.sku, 'LC-PAN-01');
  const mixedTargets = buyingAdvice('I’m new to bank fishing and targeting bass or trout.');
  assert.match(mixedTargets.reply, /which/i);
  assert.equal(buyingAdvice('Bass.', mixedTargets.pending).product.sku, 'LC-BASS-01');
});

test('pier and surf accept explicit gear answers and close incompatible weight questions', () => {
  const pier = buyingAdvice(scenarios[1][1]).pending;
  const whiting = buyingAdvice('Whiting.', pier);
  assert.match(whiting.reply, /whole saltwater outfit/);
  assert.equal(buyingAdvice('I need the whole saltwater outfit.', whiting.pending).product.sku, 'LC-PIER-02');

  const ownPierGear = buyingAdvice('Whiting. I already have a saltwater rod and reel.', pier);
  assert.match(ownPierGear.reply, /casting-weight.*entire rig/);
  const suitable = buyingAdvice('The rod is rated 2 to 4 oz. My rig weighs 2.5 oz.', ownPierGear.pending);
  assert.equal(suitable.product.sku, 'LC-RIG-02');
  const tooHeavy = buyingAdvice('The rod is rated 1–2 oz. My rig weighs 3 oz.', ownPierGear.pending);
  assert.match(tooHeavy.reply, /outside your rod/);
  assert.equal(tooHeavy.pending, undefined);

  const surf = buyingAdvice(scenarios[2][1]).pending;
  const ownSurfGear = buyingAdvice('Open beach, and I already have a surf rod and reel.', surf);
  assert.match(ownSurfGear.reply, /casting-weight.*entire rig/);
  const keepSurfGear = buyingAdvice('2–5 oz. The total is 4 oz.', ownSurfGear.pending);
  assert.match(keepSurfGear.reply, /within your rod/);
  assert.equal(keepSurfGear.pending, undefined);
  const unknown = buyingAdvice('I only know it’s rated 2–5 oz.', ownSurfGear.pending);
  assert.match(unknown.reply, /don’t have enough detail/);
  assert.equal(unknown.pending, undefined);
});
