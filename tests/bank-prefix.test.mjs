import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { bankPlaybook } from '../worker/domain/bank-playbook.mjs';
import { storefrontCatalog } from '../worker/domain/store.mjs';
import { productBySku } from '../worker/public/store/catalog.mjs';
import { Conversation } from '../worker/src/index.mjs';
import { readSettings } from '../worker/src/config.mjs';

const bass = 'I need a complete setup for bank fishing for pond bass around grass. My budget is $80.';
const panfish = 'I need a starter outfit for bluegill in a calm pond from the bank. My budget is $80.';
const website = storefrontCatalog('https://shop.example');

function selectedQuotes(messages) {
  const match = /Use both quote IDs (Q\d+) and (Q\d+)\./.exec(messages.at(-1).content);
  assert.ok(match, 'Expected the server-selected quote IDs');
  return match.slice(1);
}

async function setup(t, answer, { pilot = true, search = () => assert.fail('Unexpected website search'),
  custom = () => assert.fail('Unexpected custom search') } = {}) {
  let saved;
  const storage = {
    get: async () => structuredClone(saved),
    put: async (key, state) => { saved = structuredClone(state); },
    setAlarm: async () => {},
  };
  const prompts = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const { messages } = JSON.parse(init.body);
    prompts.push(messages);
    return Response.json({ choices: [{ message: { content: JSON.stringify(answer(messages)) } }] });
  });
  const searches = [];
  const searchBinding = (name, run) => ({ async search(query) { searches.push(name); return run(query); } });
  const env = {
    STOREFRONT: 'true', STOREFRONT_ORIGIN: 'https://shop.example', CHAT_ACCESS_MODE: 'public',
    CHAT_PROVIDER: 'deepseek', CHAT_MODEL: 'example-model', DEEPSEEK_API_KEY: 'sample',
    KNOWLEDGE_SOURCE: 'markdown-prefix', CHAT_BANK_MARKDOWN_PREFIX: String(pilot), CONVERSATIONS: {},
    SUPPORT_SEARCH: searchBinding('website', search), CUSTOM_SEARCH: searchBinding('custom', custom),
    RATE_LIMITER: { limit: async () => ({ success: true }) },
    UPSTREAM_BUDGET: { idFromName: name => name, get: () => ({ fetch: async () => new Response(null, { status: 204 }) }) },
  };
  const actor = new Conversation({ storage, blockConcurrencyWhile: callback => callback() }, env);
  const post = (path, payload) => actor.fetch(new Request('https://conversation/' + path, {
    method: 'POST', body: JSON.stringify(payload),
  }));
  assert.equal((await post('init', { ttlMs: 60_000 })).status, 201);
  return {
    actor, env, prompts, searches,
    async ask(text, turnId = randomUUID()) {
      const response = await post('turn', { text, turnId });
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      return body;
    },
  };
}

test('the bundled bank playbook matches the canonical Markdown', async () => {
  const source = await readFile(new URL('../docs/buying-playbooks/bank-fishing.md', import.meta.url), 'utf8');
  assert.equal(bankPlaybook.markdown, source.replaceAll('\r\n', '\n').trimEnd());
  assert.equal(bankPlaybook.title, source.split('\n')[0].slice(2).trim());
});

test('all stocked bank references preserve complete advice across Markdown soft wraps', async t => {
  const app = await setup(t, () => assert.fail('No model call needed to check the bundle'));
  const skus = [...new Set([...bankPlaybook.markdown.matchAll(/\((LC-[A-Z0-9-]+)\)/g)].map(match => match[1]))];
  assert.equal(skus.length, 8);
  for (const sku of skus) {
    const product = productBySku.get(sku);
    const bundled = app.actor.bankEvidence({ product });
    assert.ok(bundled?.pair, sku);
    assert.match(bundled.pair[0].text, /[.!?]$/, sku);
    assert.ok(bundled.pair[0].text.includes(`${product.name} (${sku})`), sku);
  }
  assert.match(app.actor.bankEvidence({ product: productBySku.get('LC-SPIN-32') }).pair[0].text, /1\/16 oz spinners/);
  assert.equal(app.actor.bankEvidence({ product: { ...productBySku.get('LC-BASS-01'), stock: 0 } }), undefined);
  assert.equal(app.actor.bankEvidence({ product: productBySku.get('LC-PIER-02') }), undefined);
});

test('bank drafts reuse a fixed prefix across different approved SKUs', async t => {
  const app = await setup(t, messages => ({ quotes: selectedQuotes(messages) }));
  const first = await app.ask(bass);
  const second = await app.ask('Start over. ' + panfish);
  for (const [result, sku, path] of [
    [first, 'LC-BASS-01', '/products/bank-bass-spinning-kit/'],
    [second, 'LC-PAN-01', '/products/panfish-starter-kit/'],
  ]) {
    assert.equal(result.status, 'answered');
    assert.deepEqual(result.sources.map(source => source.key), [bankPlaybook.key, website.find(doc => doc.sku === sku).key]);
    assert.equal(result.sources.find(source => source.url)?.url, path);
    assert.deepEqual(result.cartActions, [{ sku, quantity: 1 }]);
  }
  assert.deepEqual(app.prompts[0].slice(0, 2), app.prompts[1].slice(0, 2));
  assert.match(app.prompts[0][1].content, /Public bank-fishing references/);
  assert.match(app.prompts[0].at(-1).content, /LC-BASS-01/);
  assert.match(app.prompts[1].at(-1).content, /LC-PAN-01/);
  assert.equal(app.searches.length, 0);
});

test('bank mode preserves budget corrections, cart quantities, ambiguity, and owned gear', async t => {
  const app = await setup(t, messages => ({ quotes: selectedQuotes(messages) }));
  await app.ask(bass);
  const tighter = await app.ask('Actually, my budget is $50.');
  assert.equal(tighter.status, 'answered');
  assert.match(tighter.reply, /Pond Path Bass Outfit costs \$39\.00/);
  assert.deepEqual(tighter.sources.map(source => source.key), ['shop-pond-path-bass-outfit.md', bankPlaybook.key]);
  assert.deepEqual(tighter.cartActions, [{ sku: 'LC-BANK-20', quantity: 1 }]);
  const cart = await app.ask('Add 2 of it to my cart.');
  assert.equal(cart.status, 'cart_confirmation');
  assert.deepEqual(cart.cartActions, [{ sku: 'LC-BANK-20', quantity: 2 }]);
  const underBudget = await app.ask('Actually, my budget is $30.');
  assert.equal(underBudget.status, 'fallback');
  assert.deepEqual(underBudget.cartActions ?? [], []);
  const own = await app.ask('Start over. I already own a rod and reel for bank fishing for pond bass around grass. What should I buy with a $80 budget?');
  assert.match(own.reply, /outfit you own/);
  assert.deepEqual(own.cartActions ?? [], []);
  assert.equal((await app.ask('Is the Dockside in stock?')).status, 'clarify');
  assert.equal(app.prompts.length, 1);
  assert.equal(app.searches.length, 0);
});

test('foreign bundled quote IDs cannot change the selected product or price', async t => {
  const app = await setup(t, messages => {
    const foreign = /\[(Q\d+)\] Panfish Starter Kit costs \$45\.00\./.exec(messages[1].content);
    assert.ok(foreign);
    return { answer: 'The Panfish Starter Kit costs $45.00.', quotes: [foreign[1]] };
  });
  const result = await app.ask(bass);
  assert.match(result.reply, /Bank Bass Spinning Kit costs \$64\.00/);
  assert.doesNotMatch(result.reply, /Panfish Starter Kit|\$45\.00/);
  assert.deepEqual(result.cartActions, [{ sku: 'LC-BASS-01', quantity: 1 }]);
});

test('bank draft review rejection and partial citations recover both verified sources', async t => {
  const app = await setup(t, messages => {
    if (messages[0].content.startsWith('Review a proposed reply')) return { supported: false };
    const quotes = selectedQuotes(messages);
    if (messages.at(-1).content.includes('LC-PAN-01')) return { quotes: [quotes[0]] };
    return { answer: 'Buy the Bank Bass Spinning Kit (LC-BASS-01) at $64.00. It comes with hooks.', quotes };
  });
  const first = await app.ask(bass);
  assert.match(first.reply, /Bank Bass Spinning Kit costs \$64\.00/);
  assert.doesNotMatch(first.reply, /comes with hooks/);
  const verify = JSON.parse(app.prompts[1][1].content);
  assert.deepEqual(verify.evidence.map(item => item.title).toSorted(),
    ['Bank Bass Spinning Kit', 'Bank Fishing Buying Playbook']);
  const second = await app.ask('Start over. ' + panfish);
  assert.equal(second.sources.length, 2);
  assert.deepEqual(second.cartActions, [{ sku: 'LC-PAN-01', quantity: 1 }]);
  assert.equal(app.searches.length, 0);
});

test('bank mode uses both search bindings if the bundled price cannot be verified', async t => {
  const product = website.find(doc => doc.sku === 'LC-BASS-01');
  const chunk = doc => ({ chunks: [{ id: doc.key, item: { key: doc.key }, text: doc.markdown }] });
  const app = await setup(t, messages => {
    assert.doesNotMatch(messages[1].content, /Public bank-fishing references/);
    return { quotes: ['Q1', 'Q2'] };
  }, { search: () => chunk(product), custom: () => chunk(bankPlaybook) });
  app.actor.catalog = app.actor.catalog.map(doc => doc.sku === 'LC-BASS-01'
    ? { ...doc, markdown: doc.markdown.replace('$64.00', '$640.00') }
    : doc);
  const reply = await app.ask(bass);
  assert.match(reply.reply, /\$64\.00/);
  assert.doesNotMatch(reply.reply, /\$640\.00/);
  assert.deepEqual(reply.cartActions, [{ sku: 'LC-BASS-01', quantity: 1 }]);
  assert.deepEqual(app.searches, ['custom', 'website']);
});

test('bank pilot uses AI Search when disabled or outside its scope', async t => {
  const product = website.find(doc => doc.sku === 'LC-BASS-01');
  const chunk = doc => ({ chunks: [{ id: doc.key, item: { key: doc.key }, text: doc.markdown }] });
  const app = await setup(t, messages => {
    assert.doesNotMatch(messages[1].content, /Public bank-fishing references/);
    return { quotes: ['Q1', 'Q2'] };
  }, { pilot: false, search: () => chunk(product), custom: () => chunk(bankPlaybook) });
  assert.equal((await app.ask(bass)).status, 'answered');
  assert.deepEqual(app.searches, ['custom', 'website']);
  app.env.CHAT_BANK_MARKDOWN_PREFIX = 'true';
  assert.equal((await app.ask('How much does the Bank Bass Spinning Kit cost?')).status, 'answered');
  assert.deepEqual(app.searches, ['custom', 'website', 'website']);
  assert.ok(readSettings({ ...app.env, KNOWLEDGE_SOURCE: 'ai-search' }).issues.includes(
    'Bank Markdown pilot requires KNOWLEDGE_SOURCE=markdown-prefix.'));
});
