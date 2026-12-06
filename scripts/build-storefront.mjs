import { lstat, mkdir, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categories, priceText, products } from '../worker/public/store/catalog.mjs';
import { shopPages } from '../worker/public/store/shop-pages.mjs';

const root = process.env.STOREFRONT_OUTPUT
  ? resolve(process.env.STOREFRONT_OUTPUT)
  : fileURLToPath(new URL('../worker/public/', import.meta.url));
await mkdir(root, { recursive: true });
const storefront = new URL(process.env.STOREFRONT_ORIGIN || 'https://lanterncove.jaredchu.com');
if (!['http:', 'https:'].includes(storefront.protocol) || storefront.href !== storefront.origin + '/') {
  throw new Error('STOREFRONT_ORIGIN must be a bare HTTP or HTTPS origin.');
}
const origin = storefront.origin;
const siteName = 'Lantern Cove Tackle';
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const jsonScript = value => JSON.stringify(value).replace(/</g, '\\u003c');

const header = '<header class="site-head"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">◈</span><span>Lantern Cove<small>TACKLE CO.</small></span></a><nav aria-label="Shop"><a href="/#shop">Shop gear</a><a href="/about/">About</a><button class="text-button" type="button" data-guide>Ask the guide</button></nav><a class="cart-link" href="/cart/">Cart <span data-cart-count aria-label="items">0</span></a></header>';
const pageLinks = shopPages.map(page => '<a href="' + page.path + '">' + escape(page.title) + '</a>').join('');
const footer = '<footer class="site-foot"><div><a class="brand" href="/"><span class="brand-mark" aria-hidden="true">◈</span><span>Lantern Cove<small>TACKLE CO.</small></span></a><p>Fictional shop demo. Products, prices, and stock are examples.</p></div><nav aria-label="Shop information">' + pageLinks + '</nav><a href="https://github.com/jaredchu/ai-workflow-chatbot">Project source ↗</a></footer>';
const chat = '<dialog class="guide" id="guide" aria-labelledby="guide-title"><header class="guide-head"><div><span class="kicker">LANTERN COVE TACKLE</span><h2 id="guide-title">Tackle guide</h2></div><button type="button" class="close" aria-label="Close the guide" data-guide-close>×</button></header><div class="guide-modes"><span id="provider"></span><span id="knowledge"></span><button type="button" class="text-button" id="new-chat">New chat</button></div><div id="setup" class="feedback" hidden><p>Chat setup is incomplete.</p><ul id="setup-issues"></ul></div><div id="access" class="chat-access" hidden><label for="access-code">Access code</label><input id="access-code" type="password" autocomplete="off" maxlength="200"></div><div id="turnstile" class="chat-access" hidden></div><div class="guide-transcript"><ol id="messages" class="messages" aria-live="polite"></ol><div id="starter"><p>Tell me where you fish, what you’re after, or your budget.</p><div id="examples" class="examples"></div></div></div><div id="feedback" class="feedback" hidden><p id="chat-error" role="status"></p><button id="retry" type="button">Retry</button></div><form id="composer" class="composer"><label class="sr-only" for="message">Ask a question</label><textarea id="message" rows="2" maxlength="1000" required aria-describedby="composer-keys" placeholder="Ask about gear or the shop…"></textarea><button id="send" type="submit">Send</button><p id="composer-keys">Enter to send, Shift+Enter for a new line.</p></form></dialog>';

const tile = product => '<div class="product-photo tile-' + product.image + '" role="img" aria-label="' + escape(product.name) + ' studio photo"></div>';
const addButton = product => '<button type="button" class="button add-button" data-add-sku="' + escape(product.sku) + '">Add to cart</button>';
function render(title, description, body, { path = '/', data, dataId, indexable = true } = {}) {
  const canonical = origin + path;
  const social = {
    'og:type': 'website',
    'og:site_name': siteName,
    'og:title': title,
    'og:description': description,
    'og:url': canonical,
    'og:image': origin + '/media/harbor.jpg',
    'og:image:alt': 'Fishing tackle beside a foggy harbor',
  };
  const schema = path === '/'
    ? { '@context': 'https://schema.org', '@type': 'WebSite', '@id': origin + '/#website', name: siteName, url: canonical }
    : { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonical,
        isPartOf: { '@id': origin + '/#website' } };
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    escape(title) + '</title><meta name="description" content="' + escape(description) + '"><link rel="canonical" href="' +
    escape(canonical) + '"><link rel="stylesheet" href="/storefront.css">' +
    Object.entries(social).map(([property, value]) => '<meta property="' + property + '" content="' + escape(value) + '">').join('') +
    '<meta name="twitter:card" content="summary_large_image">' +
    (indexable ? '<script type="application/ld+json">' + jsonScript(schema) + '</script>' : '<meta name="robots" content="noindex,follow">') +
    (data ? '<script type="application/json" id="' + dataId + '">' + jsonScript(data) + '</script>' : '') +
    '<script type="module" src="/shop.mjs"></script><script type="module" src="/app.mjs"></script></head><body>' +
    '<a class="skip-link" href="#main">Skip to content</a>' + header + body + footer +
    '<button class="guide-float" type="button" data-guide><span aria-hidden="true">✦</span> Ask the tackle guide</button>' +
    '<p id="shop-notice" class="shop-notice" role="status" hidden></p>' + chat + '</body></html>\n';
}

function card(product) {
  return '<article class="product-card" data-category="' + escape(product.category) + '"><a class="product-image-link" href="' +
    product.path + '">' + tile(product) + (product.badge ? '<span class="product-badge">' + escape(product.badge) + '</span>' : '') +
    '</a><div class="card-copy"><p class="kicker">' + escape(product.category) + '</p><h3><a href="' + product.path + '">' +
    escape(product.name) + '</a></h3><p class="summary">' + escape(product.summary) + '</p><div class="card-bottom"><strong>' +
    priceText(product.price) + '</strong>' + (product.stock ? addButton(product) : '<span>Out of stock</span>') + '</div></div></article>';
}

const filters = ['All gear', ...categories].map((name, index) => '<button type="button" data-filter="' +
  escape(index ? name : 'all') + '" aria-pressed="' + (index === 0) + '">' + escape(name) + '</button>').join('');
const home = '<main id="main"><section class="hero"><div class="hero-inner"><p class="kicker">GEAR FOR THE WATER AHEAD</p><h1>Good days start<br>at the water.</h1><p>Browse tackle for ponds and piers, then try an AI shopping guide that cites this fictional catalog.</p><div class="hero-actions"><a class="button" href="#shop">Shop the collection <span aria-hidden="true">↗</span></a><button class="button hero-secondary" type="button" data-guide>Find your setup</button></div></div></section><nav class="store-links layout" aria-label="Shop policies"><a href="/about/">Meet Lantern Cove</a><a href="/shipping/">Shipping process</a><a href="/returns/">Returns</a></nav><section class="collection layout" id="shop" aria-labelledby="collection-title"><div class="collection-heading"><div><p class="kicker">THE TACKLE SHOP</p><h2 id="collection-title">Get rigged for the water.</h2></div><p class="catalog-count" id="product-count">' + products.length + ' products</p></div><div class="filters" aria-label="Product categories">' + filters + '</div><div class="product-grid">' + products.map(card).join('') + '</div></section><section class="guide-promo layout"><div><p class="kicker">TALK TACKLE</p><h2>Where are you fishing?</h2><p>Tell the guide your spot, target species, or budget. It will look through the shop catalog with you.</p></div><button class="button" type="button" data-guide>Ask the guide ↗</button></section></main>';
await writeFile(join(root, 'index.html'), render('Lantern Cove Tackle | AI shopping guide demo', 'Explore a fictional fishing tackle shop and try an AI shopping guide that cites product specifications and sample shop policies.', home));

for (const product of products) {
  const data = {
    '@context': 'https://schema.org', '@type': 'Product', url: origin + product.path, name: product.name,
    sku: product.sku, category: product.category, description: product.description,
    additionalProperty: product.specs.map(([name, value]) => ({ '@type': 'PropertyValue', name, value })).concat([
      { '@type': 'PropertyValue', name: 'In the package', value: product.includes },
      { '@type': 'PropertyValue', name: 'On the water', value: product.tip },
    ]),
    offers: { '@type': 'Offer', price: (product.price / 100).toFixed(2), priceCurrency: 'USD',
      availability: product.stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  };
  const detail = '<main id="main" class="layout detail"><nav aria-label="Breadcrumb"><a href="/#shop">Shop gear</a><span aria-hidden="true"> / </span>' +
    escape(product.category) + '</nav><article id="product-facts" class="index-content" data-sku="' + escape(product.sku) + '"><div class="detail-top">' +
    tile(product) + '<div class="detail-info"><p class="kicker">' + escape(product.category) + '</p><h1>' +
    escape(product.name) + '</h1><p class="detail-summary">' + escape(product.summary) +
    '</p><p class="detail-price">' + priceText(product.price) + '</p><p class="availability">' +
    (product.stock ? 'In stock' : 'Out of stock') + ' · SKU ' + escape(product.sku) + '</p>' +
    (product.stock ? '<div class="purchase"><label>Quantity<input data-quantity type="number" inputmode="numeric" min="1" max="' +
      product.stock + '" value="1"></label>' + addButton(product) + '</div>' : '') +
    '<button class="text-button" type="button" data-guide data-guide-prompt="' +
    escape('What should I know about the ' + product.name + '?') + '">Ask the guide about this product ↗</button></div></div>' +
    '<div class="detail-sections"><section><h2>About this product</h2><p>' + escape(product.description) +
    '</p><h3>In the package</h3><p>' + escape(product.includes) + '</p><h3>On the water</h3><p>' +
    escape(product.tip) + '</p></section><section><h2>Specifications</h2><dl>' +
    product.specs.map(([key, value]) => '<div><dt>' + escape(key) + '</dt><dd>' + escape(value) + '</dd></div>').join('') +
    '</dl></section></div></article></main>';
  const folder = join(root, product.path);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'index.html'), render(product.name + ' | Lantern Cove Tackle', product.summary, detail, { path: product.path, data, dataId: 'product-data' }));
}

for (const page of shopPages) {
  const content = page.sections.map(section => '<section><h2>' + escape(section.heading) + '</h2>' +
    section.paragraphs.map(paragraph => '<p>' + escape(paragraph) + '</p>').join('') + '</section>').join('');
  const contact = page.slug === 'contact'
    ? '<a class="button" href="https://github.com/jaredchu/ai-workflow-chatbot/issues">Project feedback on GitHub ↗</a>'
    : '';
  const project = page.slug === 'about'
    ? '<section><h2>How the demo was built</h2><p><a href="https://cv.jaredchu.com/">Jared Chu</a> built this storefront to show how an AI assistant can cite product and policy pages and let the shopper confirm cart changes.</p><p>Read the <a href="https://github.com/jaredchu/ai-workflow-chatbot/blob/main/docs/workflow-guide.md#how-i-built-and-verified-the-storefront">four-skill workflow</a> to see how the demo was tested. <a href="https://navseo.com/">NavSEO</a> informed the storefront’s crawl and search visibility checks.</p></section>'
    : '';
  const body = '<main id="main" class="layout shop-page"><a href="/#shop">← Shop gear</a><article class="index-content">' +
    '<h1>' + escape(page.title) + '</h1><p class="page-lead">' + escape(page.summary) + '</p>' + content + project +
    '</article>' + contact + '<nav aria-label="More shop information">' + pageLinks + '</nav></main>';
  const data = { ...page, url: origin + page.path };
  const folder = join(root, page.path);
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, 'index.html'), render(page.title + ' | Lantern Cove Tackle', page.summary, body, { path: page.path, data, dataId: 'store-page-data' }));
}

await mkdir(join(root, 'cart'), { recursive: true });
await writeFile(join(root, 'cart/index.html'), render('Your cart | Lantern Cove Tackle', 'Review and edit your fictional tackle shop cart.',
  '<main id="main" class="layout cart"><a href="/#shop">← Back to shop</a><p class="kicker">LANTERN COVE TACKLE</p><h1>Your cart</h1><div class="cart-layout"><section id="cart-items" aria-label="Cart items"></section><aside class="order-summary"><h2>Order summary</h2><p>Subtotal <strong id="cart-total">$0.00</strong></p><p>This sample cart does not take payments or place orders. <a href="/shipping/">View the shipping example</a>.</p><a class="button" href="/#shop">Keep shopping</a></aside></div></main>', { path: '/cart/', indexable: false }));

const listedPaths = ['/', ...[...products, ...shopPages].map(item => item.path)];
await writeFile(join(root, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  listedPaths.map(path => '  <url><loc>' + escape(origin + path) + '</loc></url>').join('\n') + '\n</urlset>\n');
await writeFile(join(root, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + origin + '/sitemap.xml\n');

// Retire only product pages previously emitted by this builder. Leave
// hand-written pages and other files in those directories alone.
const productRoot = join(root, 'products');
const currentProductPages = new Set(products.map(product => join(root, product.path, 'index.html')));
await mkdir(productRoot, { recursive: true });
const productFiles = (await lstat(productRoot)).isDirectory()
  ? await readdir(productRoot, { recursive: true, withFileTypes: true }) : [];
for (const entry of productFiles) {
  if (!entry.isFile() || entry.name !== 'index.html') continue;
  const folder = entry.parentPath;
  const index = join(folder, entry.name);
  if (currentProductPages.has(index)) continue;
  const html = await readFile(index, 'utf8');
  const block = /<script type="application\/json" id="product-data">([\s\S]*?)<\/script>/.exec(html);
  if (!block) continue;
  let data;
  try { data = JSON.parse(block[1]); } catch { continue; }
  if (data?.['@type'] !== 'Product' || !data.sku || typeof data.url !== 'string') continue;
  const canonical = URL.parse(data.url);
  const publicPath = '/' + relative(root, folder).split(sep).join('/');
  if (!canonical || !['http:', 'https:'].includes(canonical.protocol) || canonical.search || canonical.hash
      || canonical.pathname.replace(/\/$/, '') !== new URL(publicPath, origin).pathname) continue;
  await unlink(index);
  for (let directory = folder; directory !== productRoot; directory = dirname(directory)) {
    try { await rmdir(directory); } catch (error) {
      if (error.code === 'ENOTEMPTY' || error.code === 'EEXIST') break;
      if (error.code !== 'ENOENT') throw error;
    }
  }
}
