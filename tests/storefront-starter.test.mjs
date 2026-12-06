import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const origin = 'https://shop.example';
const desk = {
  sku: 'DESK-01', slug: 'desk', path: '/products/walnut-desk/', name: 'Walnut Desk',
  price: 100_000, stock: 2, image: 0, category: 'Desks', summary: 'A solid walnut desk.',
  description: 'A solid walnut desk. The desk has two drawers.',
  includes: 'One walnut desk.', tip: 'Use a dry cloth.', specs: [['Width', '60 inches']],
};

async function buildStorefront(output, suffix = '') {
  const oldOutput = process.env.STOREFRONT_OUTPUT;
  const oldOrigin = process.env.STOREFRONT_ORIGIN;
  process.env.STOREFRONT_OUTPUT = output;
  process.env.STOREFRONT_ORIGIN = origin;
  try {
    await import('../scripts/build-storefront.mjs' + suffix);
  } finally {
    if (oldOutput === undefined) delete process.env.STOREFRONT_OUTPUT;
    else process.env.STOREFRONT_OUTPUT = oldOutput;
    if (oldOrigin === undefined) delete process.env.STOREFRONT_ORIGIN;
    else process.env.STOREFRONT_ORIGIN = oldOrigin;
  }
}

test('a non-fishing catalog can use the storefront, export prices and rebuild retired URLs', async t => {
  const retired = { ...desk, sku: 'DESK-00', slug: 'old-desk', path: '/products/old-desk/' };
  const soldOut = { ...desk, sku: 'DESK-02', slug: 'oak-desk', path: '/products/oak-desk/', name: 'Oak Desk', stock: 0 };
  const domain = {
    name: 'Furniture Guide', purpose: 'choosing home office furniture', terms: ['desk', 'furniture'],
    samplePrompts: ['Tell me about the Walnut Desk.'], messages: { refuse: 'I help with furniture.', fallback: 'No catalog results.' },
  };

  const scopeURL = new URL('../worker/domain/scope.mjs', import.meta.url);
  const catalogURL = new URL('../worker/public/store/catalog.mjs', import.meta.url);
  const modules = new Map([
    [scopeURL.href, 'export const domain = ' + JSON.stringify(domain) + ';'],
    [catalogURL.href, 'export { priceText, productMarkdown } from ' + JSON.stringify(catalogURL.href + '?original') + ';'
      + 'export const products = ' + JSON.stringify([desk, soldOut]) + ';'
      + 'export const productBySku = new Map(products.map(item => [item.sku, item]));'
      + 'export const categories = ["Desks"];'],
  ]);
  const hook = registerHooks({
    load(url, context, nextLoad) {
      return modules.has(url) ? { format: 'module', source: modules.get(url), shortCircuit: true } : nextLoad(url, context);
    },
  });
  t.after(() => hook.deregister());

  const { default: worker, Conversation } = await import('../worker/src/index.mjs');
  const { buildCasualMessages, buildDraftCheck } = await import('../worker/src/answer.mjs');
  const { shopProductMarkdown, storefrontCatalog, verifiedProductPrice } = await import('../worker/domain/store.mjs');
  const data = new Map();
  const storage = {
    get: async key => structuredClone(data.get(key)),
    put: async (key, value) => data.set(key, structuredClone(value)),
    setAlarm: async () => {},
  };
  let actor;
  const env = {
    STOREFRONT: 'true', LANTERN_COVE_ADVISOR: 'false',
    ASSETS: { fetch: async () => assert.fail('The fixture catalog is bundled') },
    CONVERSATIONS: {
      idFromName: id => id,
      get: () => ({ fetch: (url, init) => actor.fetch(new Request(url, init)) }),
    },
  };
  actor = new Conversation({ storage, blockConcurrencyWhile: callback => callback() }, env);
  const request = async (path, body) => {
    const response = await worker.fetch(new Request(origin + path, body && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }), env);
    return response.json();
  };
  const info = await request('/api/info');
  assert.equal(info.assistant.name, domain.name);
  assert.deepEqual(info.samplePrompts, domain.samplePrompts);
  const { conversationId } = await request('/api/conversations', {});
  const ask = text => request('/api/chat', { conversationId, turnId: randomUUID(), text });
  const reset = await ask('Start over.');
  assert.equal(reset.status, 'refused');
  assert.equal(reset.reply, domain.messages.refuse);
  assert.deepEqual(reset.sources, []);
  assert.deepEqual(reset.cartActions ?? [], []);
  assert.deepEqual((await ask(info.samplePrompts[0])).sources.map(source => source.url), [desk.path]);
  const ambiguousCart = await ask('Add that desk to my cart.');
  assert.equal(ambiguousCart.status, 'clarify');
  assert.match(ambiguousCart.reply, /\b(?:name|identify|which)\b/i);
  assert.doesNotMatch(ambiguousCart.reply, /Bank Bass/);
  assert.deepEqual(ambiguousCart.sources, []);
  assert.deepEqual(ambiguousCart.cartActions ?? [], []);
  assert.match(buildCasualMessages(domain, [], 'Hello.')[0].content, /Furniture Guide/);
  assert.match(buildDraftCheck(domain, 'Hello.', 'Hello!', [])[0].content, /Furniture Guide/);

  const output = await mkdtemp(join(tmpdir(), 'storefront-starter-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  const oldFolder = join(output, retired.path);
  const handWritten = join(output, 'products', 'manual');
  await mkdir(oldFolder, { recursive: true });
  await mkdir(handWritten, { recursive: true });
  await writeFile(join(oldFolder, 'index.html'),
    '<script type="application/json" id="product-data">' + JSON.stringify({
      '@type': 'Product', url: origin + retired.path, sku: retired.sku,
    }) + '</script>');
  await writeFile(join(oldFolder, 'attachment.txt'), 'Keep this file.');
  await writeFile(join(handWritten, 'index.html'), '<h1>Custom page</h1>');

  await buildStorefront(output);
  await assert.rejects(readFile(join(oldFolder, 'index.html')), { code: 'ENOENT' });
  assert.equal(await readFile(join(oldFolder, 'attachment.txt'), 'utf8'), 'Keep this file.');
  assert.equal(await readFile(join(handWritten, 'index.html'), 'utf8'), '<h1>Custom page</h1>');
  assert.doesNotMatch(await readFile(join(output, 'sitemap.xml'), 'utf8'), /old-desk/);
  const unavailable = await readFile(join(output, soldOut.path, 'index.html'), 'utf8');
  assert.match(unavailable, /Out of stock/);
  assert.doesNotMatch(unavailable, /data-add-sku|data-quantity/);
  assert.doesNotMatch(await readFile(join(output, 'index.html'), 'utf8'), /data-add-sku="DESK-02"/);
  const available = await readFile(join(output, desk.path, 'index.html'), 'utf8');
  const productData = JSON.parse(/id="product-data">([^<]+)<\/script>/.exec(available)[1]);
  const manifest = storefrontCatalog(origin);
  const document = manifest.find(entry => entry.sku === desk.sku);
  const markdown = shopProductMarkdown(productData, origin + desk.path);
  assert.match(markdown, /\$1,000\.00/);
  for (const text of [markdown, markdown.replace('$1,000.00', '$1000.00')]) {
    assert.equal(verifiedProductPrice(desk, [{ key: document.key, text }], manifest).price, '$1,000.00');
  }
});

test('the catalog normalizes custom product paths and preserves their slug-based search keys', async t => {
  const catalog = new URL('../worker/public/store/catalog.mjs', import.meta.url).href;
  const batch = new URL('../worker/public/store/first-batch.mjs', import.meta.url).href;
  const fixtureCatalog = catalog + '?explicit-path';
  const fixtureBatch = batch + '?explicit-path';
  const fixtureStore = new URL('../worker/domain/store.mjs?explicit-path', import.meta.url).href;
  const fixtureBuilder = new URL('../scripts/build-storefront.mjs?explicit-path', import.meta.url).href;
  const nestedDesk = { ...desk, path: '/products/desks/walnut' };
  const sideDesk = { ...desk, sku: 'DESK-03', slug: 'side-desk', path: 'products/desks/side/' };
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const resolved = nextResolve(specifier, context);
      if (resolved.url === batch && context.parentURL === fixtureCatalog) return { ...resolved, url: fixtureBatch };
      if (resolved.url === catalog && [fixtureStore, fixtureBuilder].includes(context.parentURL)) {
        return { ...resolved, url: fixtureCatalog };
      }
      return resolved;
    },
    load(url, context, nextLoad) {
      return url === fixtureBatch
        ? { format: 'module', source: 'export const firstBatch = ' + JSON.stringify([nestedDesk, sideDesk]) + ';', shortCircuit: true }
        : nextLoad(url, context);
    },
  });
  t.after(() => hook.deregister());

  const { productBySku } = await import(fixtureCatalog);
  const canonicalPath = nestedDesk.path + '/';
  assert.equal(productBySku.get(desk.sku).path, canonicalPath);
  assert.equal(productBySku.get(sideDesk.sku).path, '/' + sideDesk.path);
  assert.equal(productBySku.get('LC-BASS-01').path, '/products/bank-bass-spinning-kit/');
  const { storefrontCatalog } = await import(fixtureStore);
  const entry = storefrontCatalog(origin).find(item => item.sku === desk.sku);
  assert.equal(entry.key, 'shop-desk.md');
  assert.equal(entry.path, canonicalPath);
  assert.deepEqual(entry.aliases, [origin + canonicalPath, origin + nestedDesk.path]);

  const output = await mkdtemp(join(tmpdir(), 'storefront-explicit-path-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildStorefront(output, '?explicit-path');
  const page = await readFile(join(output, canonicalPath, 'index.html'), 'utf8');
  assert.ok(page.includes('rel="canonical" href="' + origin + canonicalPath + '"'));
  assert.ok((await readFile(join(output, 'sitemap.xml'), 'utf8')).includes(origin + canonicalPath));
});

test('rebuilding retires slashless nested product pages, prunes empty ancestors and preserves neighbors', async t => {
  const catalog = new URL('../worker/public/store/catalog.mjs', import.meta.url).href;
  const fixtureCatalog = catalog + '?nested-retirement';
  const builders = ['?nested-initial', '?nested-rebuild']
    .map(suffix => new URL('../scripts/build-storefront.mjs' + suffix, import.meta.url).href);
  const before = { ...desk, path: '/products/desks/walnut/old' };
  const after = { ...desk, path: '/products/desks/walnut/new/' };
  const retired = { ...desk, sku: 'DESK-02', path: '/products/discontinued/desks/retired/' };
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const resolved = nextResolve(specifier, context);
      return resolved.url === catalog && builders.includes(context.parentURL)
        ? { ...resolved, url: fixtureCatalog } : resolved;
    },
    load(url, context, nextLoad) {
      return url === fixtureCatalog ? {
        format: 'module', shortCircuit: true,
        source: 'export { priceText } from ' + JSON.stringify(catalog) + ';'
          + 'export const products = ' + JSON.stringify([before, retired]) + ';'
          + 'export const categories = ["Desks"];',
      } : nextLoad(url, context);
    },
  });
  t.after(() => hook.deregister());

  const output = await mkdtemp(join(tmpdir(), 'storefront-nested-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildStorefront(output, '?nested-initial');
  const previousPage = join(output, before.path, 'index.html');
  const retiredPage = join(output, retired.path, 'index.html');
  const original = await readFile(previousPage, 'utf8');
  assert.ok(original.includes('"sku":"DESK-01"'));
  const parent = join(output, 'products/desks/walnut/index.html');
  const attachment = join(output, before.path, 'attachment.txt');
  const misplaced = join(output, 'products/desks/walnut/manual/index.html');
  await mkdir(join(output, 'products/desks/walnut/manual'));
  await writeFile(parent, '<h1>Hand-written category</h1>');
  await writeFile(attachment, 'Keep this file.');
  await writeFile(misplaced, original);

  const { products } = await import(fixtureCatalog);
  products.splice(0, products.length, after);
  await buildStorefront(output, '?nested-rebuild');
  await assert.rejects(readFile(previousPage), { code: 'ENOENT' });
  await assert.rejects(readFile(retiredPage), { code: 'ENOENT' });
  await assert.rejects(readFile(join(output, 'products/discontinued')), { code: 'ENOENT' });
  assert.equal(await readFile(parent, 'utf8'), '<h1>Hand-written category</h1>');
  assert.equal(await readFile(attachment, 'utf8'), 'Keep this file.');
  assert.equal(await readFile(misplaced, 'utf8'), original);
  assert.ok((await readFile(join(output, after.path, 'index.html'), 'utf8')).includes(origin + after.path));
  const sitemap = await readFile(join(output, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes(origin + after.path));
  assert.ok(!sitemap.includes(origin + before.path));
  assert.ok(!sitemap.includes(origin + retired.path));
});
