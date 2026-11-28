import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { products } from '../worker/public/store/catalog.mjs';
import { shopPages } from '../worker/public/store/shop-pages.mjs';
import { shopPageMarkdown } from '../worker/domain/store.mjs';

const args = process.argv.slice(2);
const site = new URL(args[0] ?? 'http://127.0.0.1:8787/');
if (!['http:', 'https:'].includes(site.protocol) || site.href !== site.origin + '/') {
  throw new Error('Provide a bare storefront origin as the first argument.');
}
const upload = args[1] === '--upload';
if ((upload && args.length !== 2) || (!upload && (args[1] !== '--out' || args.length !== 3))) {
  throw new Error('Usage: node scripts/sync-store-search.mjs <storefront origin> (--out <folder> | --upload)');
}

async function siteText(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Could not fetch ' + new URL(url).pathname + ' (HTTP ' + response.status + ').');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let result = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 512_000) {
      await reader.cancel();
      throw new Error('The storefront page exceeded the synchronization limit.');
    }
    result += decoder.decode(value, { stream: true });
  }
  return result + decoder.decode();
}

const sitemap = await siteText(new URL('/sitemap.xml', site));
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const expectedUrls = [...products, ...shopPages].map(item => new URL(item.path, site).href);
const contentUrls = urls.filter(url => url !== site.href);
if (contentUrls.length !== expectedUrls.length || new Set(urls).size !== urls.length || contentUrls.some(url => !expectedUrls.includes(url))) {
  throw new Error('The served sitemap must list every known product and shop page on this origin. Set STOREFRONT_ORIGIN and rebuild before publishing.');
}

async function productDocument(product) {
  const href = new URL(product.path, site).href;
  const html = await siteText(href);
  const raw = /<script type="application\/(?:json|ld\+json)" id="product-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!raw) throw new Error('Missing product data on ' + product.path);
  const data = JSON.parse(raw);
  if (data['@type'] !== 'Product' || data.url !== href || data.sku !== product.sku || data.offers?.priceCurrency !== 'USD' ||
      typeof data.name !== 'string' || typeof data.description !== 'string' ||
      !/^\d+\.\d{2}$/.test(data.offers.price) || !['https://schema.org/InStock', 'https://schema.org/OutOfStock'].includes(data.offers.availability) ||
      !Array.isArray(data.additionalProperty)) {
    throw new Error('Invalid product data on ' + product.path);
  }
  const facts = data.additionalProperty.map(property => {
    if (typeof property.name !== 'string' || typeof property.value !== 'string') throw new Error('Invalid product detail on ' + product.path);
    return '- ' + property.name + ': ' + property.value;
  });
  return {
    key: 'shop-' + product.slug + '.md',
    text: ['# ' + data.name, '## Overview', data.name + ' costs $' + data.offers.price + '.',
      data.description, 'SKU: ' + data.sku,
      data.offers.availability.endsWith('/InStock') ? 'Availability: In stock.' : 'Availability: Out of stock.',
      '## Specifications', ...facts,
      '## Source', 'Product page: ' + href].join('\n') + '\n',
  };
}

async function policyDocument(page) {
  const href = new URL(page.path, site).href;
  const html = await siteText(href);
  const raw = /<script type="application\/json" id="store-page-data">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (!raw) throw new Error('Missing shop information on ' + page.path);
  const data = JSON.parse(raw);
  if (data.url !== href || data.slug !== page.slug || data.path !== page.path ||
      typeof data.title !== 'string' || typeof data.summary !== 'string' ||
      !Array.isArray(data.sections) || !data.sections.length) {
    throw new Error('Invalid shop information on ' + page.path);
  }
  for (const section of data.sections) {
    if (typeof section?.heading !== 'string' || !Array.isArray(section.paragraphs) ||
        !section.paragraphs.length || section.paragraphs.some(paragraph => typeof paragraph !== 'string')) {
      throw new Error('Invalid shop information section on ' + page.path);
    }
  }
  return { key: 'store-' + page.slug + '.md', text: shopPageMarkdown(data) + '\n## Source\nShop page: ' + href + '\n' };
}

const documents = await Promise.all([...products.map(productDocument), ...shopPages.map(policyDocument)]);
if (upload) {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, AI_SEARCH_INSTANCE: instance } = process.env;
  if (!/^[a-f0-9]{32}$/i.test(account ?? '') || !token || !/^[a-z0-9-]+$/.test(instance ?? '')) {
    throw new Error('Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (AI Search Edit and Run) and AI_SEARCH_INSTANCE.');
  }
  const api = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai-search/namespaces/default/instances/' + instance + '/items';
  for (const document of documents) {
    const uploadBody = new FormData();
    uploadBody.set('file', new Blob([document.text], { type: 'text/markdown' }), document.key);
    const response = await fetch(api, {
      method: 'POST', headers: { authorization: 'Bearer ' + token }, body: uploadBody,
      redirect: 'error', signal: AbortSignal.timeout(20000),
    });
    const receipt = await response.json().catch(() => ({}));
    if (!response.ok || !receipt.success) throw new Error('AI Search rejected ' + document.key + ' (HTTP ' + response.status + ').');
  }
  console.log('Uploaded ' + documents.length + ' website-derived catalog and shop documents. Wait for indexing before testing retrieval.');
} else {
  const folder = resolve(args[2]);
  await mkdir(folder, { recursive: true });
  for (const document of documents) await writeFile(join(folder, document.key), document.text);
  console.log('Fetched ' + documents.length + ' catalog and shop pages and wrote their AI Search documents.');
}
