import { priceText, productBySku, productMarkdown, products } from '../public/store/catalog.mjs';
import { shopPages } from '../public/store/shop-pages.mjs';
import { domain } from './scope.mjs';

export const storeDomain = {
  ...domain,
  purpose: 'choosing tackle and understanding Lantern Cove’s sample shop policies',
  messages: {
    ...domain.messages,
    refuse: 'I can help with Lantern Cove’s tackle and sample shop policies. Ask about gear, shipping, returns, or privacy.',
    fallback: 'I couldn’t find that in the sample catalog or shop information.',
  },
};

export function shopPageMarkdown(page) {
  return ['# ' + page.title, '## Overview', page.summary,
    ...page.sections.flatMap(section => ['## ' + section.heading, ...section.paragraphs]),
  ].join('\n');
}

const policyQuestions = [
  ['privacy', /\b(?:privacy|personal data|personal information|cookies?|chat history|delete (?:my )?(?:chat|data)|stor(?:e|ed|es|ing) (?:my )?(?:chats?|messages?))\b/i],
  ['returns', /\b(?:return policy|returns?|refunds?|exchanges?|warranty|damaged (?:item|order))\b/i],
  ['shipping', /\b(?:ship(?:ping|ped|s)?|deliver(?:y|ies|ed)?|tracking|dispatch(?:ed)?)\b/i],
  ['contact', /\b(?:contact (?:the )?(?:shop|store|you)|customer service|shop support|support email|phone number|report a bug)\b/i],
  ['about', /\b(?:about (?:lantern cove|the shop|the store)|where (?:is|are) (?:the shop|the store|you) (?:based|located)|shop hours|store hours|who (?:runs|owns) (?:the shop|lantern cove))\b/i],
];

export function shopPageForQuestion(text, previousKey) {
  const match = policyQuestions.find(([, pattern]) => pattern.test(text));
  if (match) return shopPages.find(page => page.slug === match[0]);
  if (previousKey && /^(?:(?:what|how) about|and)\b/i.test(text)) {
    return shopPages.find(page => previousKey === 'store-' + page.slug + '.md');
  }
}

export function storefrontCatalog(origin) {
  const base = origin ? new URL(origin).origin : null;
  const aliasesFor = path => base ? [base + path, base + path.slice(0, -1)] : [];
  const productEntries = products.map(product => ({
    key: 'shop-' + product.slug + '.md',
    title: product.name,
    path: product.path,
    sku: product.sku,
    markdown: productMarkdown(product),
    aliases: aliasesFor(product.path),
  }));
  return productEntries.concat(shopPages.map(page => ({
    key: 'store-' + page.slug + '.md',
    title: page.title,
    path: page.path,
    policy: page.slug,
    markdown: shopPageMarkdown(page),
    aliases: aliasesFor(page.path),
  })));
}

const aliases = {
  'LC-BASS-01': ['bank bass kit', 'bank bass kits'],
  'LC-PIER-02': ['pier combo', 'saltwater pier combo', 'pier saltwater combo'],
  'LC-PAN-01': ['panfish kit', 'panfish kits'],
  'LC-LINE-20': ['harbor braid', 'harbor braid spool'],
  'LC-RIG-02': ['pier tackle set', 'terminal tackle set'],
  'LC-BOX-06': ['pocket organizer', 'cove organizer'],
  'LC-ROD-70': ['drift rod', 'drift spinning rod'],
  'LC-REEL-30': ['tideglass reel', 'tideglass reels'],
  'LC-TROUT-08': ['backwater trout kit', 'backwater trout kits'],
  'LC-SURF-09': ['south jetty kit', 'south jetty kits'],
  'LC-LEAD-15': ['clearwater leader', 'clearwater leaders'],
  'LC-MONO-10': ['dockside mono', 'dockside mono spools'],
  'LC-JIG-13': ['mudline jigs', 'mudline jig set'],
  'LC-LURE-14': ['silverwake minnows', 'silverwake set'],
  'LC-PLAS-15': ['pond edge paddletail pack', 'pond edge paddletail packs'],
  'LC-TRAY-16': ['camp cove tray', 'camp cove trays'],
  'LC-TOOL-17': ['dockside pliers', 'split ring pliers'],
  'LC-SLEEVE-18': ['harbor rod sleeves', 'harbor sleeve'],
};

const searchable = text => text.toLowerCase().replace(/[^a-z0-9-]+/g, ' ').trim();
function namedProduct(text) {
  const name = searchable(text.replace(/^the\s+/i, ''));
  return products.find(product => [product.sku, product.name, product.name + ' ' + product.sku, ...(aliases[product.sku] ?? [])]
    .some(term => searchable(term) === name));
}

export function catalogDetailProduct(text) {
  const question = /^(?:what (?:should i know about|are the specs for) (.+?)|(?:what does|how much does) (.+?) cost|(?:what is the price of|how much is) (.+?)|is (.+?) in stock)[?.!]*$/i.exec(text);
  const subject = question?.slice(1).find(Boolean);
  return subject ? namedProduct(subject) : null;
}

function action(product, quantity = 1) {
  return { sku: product.sku, quantity };
}

export function cartActionsForSources(sources, manifest) {
  const skus = new Set();
  for (const source of sources) {
    const sku = manifest.find(entry => entry.key === source.key)?.sku;
    if (sku && productBySku.get(sku)?.stock > 0) skus.add(sku);
  }
  return [...skus].slice(0, 2).map(sku => action(productBySku.get(sku)));
}

const quantityWords = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, 'a dozen': 12 };
const cartStart = /^(?:(?:please|can you|could you|would you)\s+)*(?:add|put)\s+(.+?)\s*[.!?]*$/i;
const cartTarget = /\s+(?:to|in|into)\s+(?:(?:my|the)\s+)?cart$/i;
const numberAmount = /^(\d+)(?:\s*[x×]\s*|\s+(?:of\s+)?)(.+)$/i;
const wordAmount = new RegExp('^(' + Object.keys(quantityWords).sort((a, b) => b.length - a.length).join('|') + ')\\s+(?:of\\s+)?(.+)$', 'i');
const clarify = reply => ({ status: 'clarify', reply, sources: [], cartActions: [] });

export function resolveCartRequest(text, turns) {
  const request = cartStart.exec(text);
  if (!request) return null;
  const target = cartTarget.test(request[1]);
  const detail = request[1].replace(cartTarget, '');
  const amount = numberAmount.exec(detail) ?? wordAmount.exec(detail);
  const subject = amount?.[2] ?? detail;
  const quantity = amount ? (quantityWords[amount[1].toLowerCase()] ?? Number(amount[1])) : 1;
  let product = namedProduct(subject);
  if (!product && /^(?:it|that|this|one)$/i.test(subject)) {
    const actions = turns.at(-1)?.result?.cartActions;
    if (actions?.length === 1) product = productBySku.get(actions[0].sku);
  }
  if (!product) {
    if (!target) return null;
    return clarify('Which product and quantity should I add? Try “Add 2 Bank Bass kits to my cart”.');
  }
  if (!product.stock) return clarify(product.name + ' is out of stock.');
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > product.stock) {
    return clarify('Choose a quantity from 1 to ' + product.stock + ' for ' + product.name + '.');
  }
  return {
    status: 'cart_confirmation',
    reply: 'Add ' + quantity + ' × ' + product.name + ' (' + priceText(product.price) + ' each) to your cart?',
    sources: [{ key: 'shop-' + product.slug + '.md', title: product.name, url: product.path }],
    cartActions: [action(product, quantity)],
  };
}
