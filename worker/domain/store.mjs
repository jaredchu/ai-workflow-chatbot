import { priceText, productBySku, productMarkdown, products } from '../public/store/catalog.mjs';
import { shopPages } from '../public/store/shop-pages.mjs';
import { createCatalogDiscovery } from './catalog-discovery.mjs';
import { domain } from './scope.mjs';

export const storeDomain = {
  ...domain,
  purpose: 'choosing tackle and understanding Lantern Cove’s sample shop policies',
  blockedPatterns: [...domain.blockedPatterns,
    /^(?:(?:please|(?:can|could|would) you)\s+)*(?:solve|calculate)\b[^.!?\n]{0,40}(?:\bmath(?:ematics)?\b|\d)/i],
  messages: {
    ...domain.messages,
    refuse: 'I can chat and help with the shop. Tell me what you’re fishing for, or ask me about shipping or returns.',
    fallback: 'I couldn’t find that in the shop information. A product name or a bit more detail might help.',
  },
};

const smallTalk = [
  [/^(?:hi|hello|hey)(?: there)?$|^good (?:morning|afternoon|evening)$/, 'Hey! What are you fishing for? I can help you pick tackle or answer a shop question.'],
  [/^how are you(?: doing)?$/, 'I’m here and happy to chat. How’s your day going?'],
  [/^(?:(?:great|okay|ok|hey),? )?(?:thanks(?: a lot| so much| for (?:your|the) help)?|thank you(?: so much)?|cheers|thx|ty)$/, 'You’re welcome! Let me know if you want a hand with anything else.'],
  [/^what can you (?:do|help(?: me)? with)$/, 'I can help you pick tackle for where you fish, compare gear, and answer questions about the shop. What are you looking for?'],
  [/^(?:great|perfect|awesome|okay|ok|nice|cool|got it|that helps|(?:i )?appreciate it)$/, 'Glad to help.'],
];

export function storefrontSmallTalk(text) {
  const normalized = text.toLowerCase().replace(/[.!?]+$/, '').trim().replace(/\s+/g, ' ');
  const match = smallTalk.find(([pattern]) => pattern.test(normalized));
  return match && { status: 'casual', reply: match[1], sources: [] };
}

export function previousStoreTurn(turns) {
  return turns.findLast(turn => turn.result && turn.result.status !== 'casual')?.result;
}

export function storefrontSubject(text) {
  let subject = text;
  let prefix = /^([^.!?,]+)[.!?,]+\s*/.exec(subject);
  while (prefix && storefrontSmallTalk(prefix[1])) {
    subject = subject.slice(prefix[0].length);
    prefix = /^([^.!?,]+)[.!?,]+\s*/.exec(subject);
  }
  return subject || text;
}

const cartChange = /\b(?:add(?:s|ed|ing)?|put(?:s|ting)?|plac(?:e|es|ed|ing)|remov(?:e|es|ed|ing)|empty|clear|update)\b[^!?\n]{0,120}\bcart\b/i;
const cartState = /\b(?:your|the) cart (?:has been|is now|was) (?:updated|cleared|emptied)\b|\b(?:is|are|now|already) in (?:your|the) cart\b/i;
const impliedCartChange = /^added[.!]?$|\b(?:i(?:['’]ve| have| just) (?:added|put|placed|removed|ordered)|(?:i['’]ll|i will|let me|shall i|want me to|would you like me to|can i) (?:add|put|place|remove|order))\b/i;

export function mentionsCartChange(text) {
  return cartChange.test(text) || cartState.test(text) || impliedCartChange.test(text);
}

export function acceptedStoreOffer(text, reply) {
  if (!/^(?:yes|yeah|yep|sure|please do)(?:,? please)?[.!]*$/i.test(text)) return;
  const question = /(?:^|[.!?]\s+|\n)([^.!?\n]+\?)\s*$/.exec(reply)?.[1].trim();
  if (question && !mentionsCartChange(question)) return question;
}

export function shopPageMarkdown(page) {
  return ['# ' + page.title, '## Overview', page.summary,
    ...page.sections.flatMap(section => ['## ' + section.heading, ...section.paragraphs]),
  ].join('\n');
}

export function shopProductMarkdown(data, href) {
  const facts = data.additionalProperty.map(property => {
    if (typeof property.name !== 'string' || typeof property.value !== 'string') {
      throw new Error('Invalid product detail on ' + new URL(href).pathname);
    }
    return '- ' + property.name + ': ' + property.value;
  });
  return ['# ' + data.name, '## Overview', data.name + ' costs $' + data.offers.price + '.',
    data.description, 'SKU: ' + data.sku,
    data.offers.availability.endsWith('/InStock') ? 'Availability: In stock.' : 'Availability: Out of stock.',
    '## Specifications', ...facts, '## Source', 'Product page: ' + href].join('\n') + '\n';
}

const policyQuestions = [
  ['privacy', /^cookies?[?.!]*$|\b(?:privacy|personal data|personal information|browser cookies?|use cookies?|cookies? on (?:this|the) site|chat history|delete (?:my )?(?:chat|data)|stor(?:e|ed|es|ing) (?:my )?(?:chats?|messages?))\b/i],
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

// Approve only Markdown intended for the public chat. The upload itself has no public URL.
const customStoreDocuments = [
  {
    key: 'cove-rinse-card.md',
    title: 'Cove Rinse Card (sample care note)',
    topic: /\bcove rinse card\b|\b(?:rins(?:e|ing)|clean(?:ing)?|dry(?:ing)?)\b[^.!?]*\bbank bass (?:spinning )?kit\b|\bbank bass (?:spinning )?kit\b[^.!?]*\b(?:rins(?:e|ing)|clean(?:ing)?|dry(?:ing)?)\b/i,
    followUp: /\b(?:grip|sleeve|cloth|dry(?:ing)?|rins(?:e|ing)|fresh water)\b/i,
  },
];

export function customDocumentsForQuestion(text, previousKey) {
  const matches = customStoreDocuments.filter(document => document.topic.test(text));
  if (!matches.length && /^(?:(?:what|how) about|and)\b/i.test(text)) {
    return customStoreDocuments.filter(document => document.key === previousKey && document.followUp?.test(text));
  }
  return matches;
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

function websiteFolder(url) {
  if (!url) return;
  const bytes = new TextEncoder().encode(url);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, 64));
  } catch {
    // An incomplete code point cannot be sent as the exact indexed prefix.
  }
}

export function websiteProductFilters(manifest, targets) {
  if (!targets.length || targets.length > 2) return;
  const links = targets.map(entry => entry.aliases?.[0]);
  const folders = links.map(websiteFolder);
  if (folders.some(value => !value)) return;
  const unique = folders.every((folder, index) => !manifest.some(entry =>
    entry.key !== targets[index].key && entry.aliases?.some(link => websiteFolder(link) === folder)));
  if (!unique) return;
  return { folder: folders.length === 1 ? { $eq: folders[0] } : { $in: folders } };
}

const aliases = {
  'LC-BASS-01': ['bank bass kit', 'bank bass kits'],
  'LC-PIER-02': ['pier combo', 'saltwater pier combo', 'pier saltwater combo'],
  'LC-PAN-01': ['panfish kit', 'panfish kits'],
  'LC-LINE-20': ['harbor braid', 'harbor braid spool'],
  'LC-RIG-02': ['pier tackle set', 'terminal tackle set'],
  'LC-BOX-06': ['pocket organizer', 'cove organizer'],
  'LC-ROD-70': ['drift rod', 'drift spinning rod'],
  'LC-REEL-30': ['tideglass', 'tideglass reel', 'tideglass reels'],
  'LC-TROUT-08': ['backwater trout kit', 'backwater trout kits'],
  'LC-SURF-09': ['south jetty', 'south jetty kit', 'south jetty kits'],
  'LC-LEAD-15': ['clearwater leader', 'clearwater leaders'],
  'LC-MONO-10': ['dockside mono', 'dockside mono spools'],
  'LC-JIG-13': ['mudline', 'mudline jigs', 'mudline jig set'],
  'LC-LURE-14': ['silverwake', 'silverwake minnows', 'silverwake set'],
  'LC-PLAS-15': ['pond edge paddletail pack', 'pond edge paddletail packs'],
  'LC-TRAY-16': ['camp cove tray', 'camp cove trays'],
  'LC-TOOL-17': ['dockside pliers', 'split ring pliers'],
  'LC-SLEEVE-18': ['harbor rod sleeves', 'harbor sleeve'],
  'LC-HEAD-19': ['pond edge heads'],
  'LC-BANK-20': ['pond path'],
  'LC-BANK-21': ['walk-in bass kit'],
  'LC-HOOK-22': ['rail whiting hook pack', 'whiting hooks'],
  'LC-PIER-23': ['quiet rail'],
  'LC-PIER-24': ['channel rail'],
  'LC-SPOON-25': ['breakline spoon', 'breakline surf lure'],
  'LC-SURF-26': ['trough walker'],
  'LC-SURF-27': ['outer bar'],
  'LC-LEAD-28': ['surfline leader', '40 lb shock leader'],
  'LC-SINK-29': ['bottomhold sinkers'],
  'LC-SLEEVE-30': ['longhaul sleeve'],
  'LC-MONO-31': ['alder run mono', '4 lb mono'],
  'LC-SPIN-32': ['creekbend spinners', 'trout spinner refill'],
  'LC-SINK-33': ['slackwater sinkers', 'light sinker refill'],
  'LC-NET-34': ['rail reach net', 'pier drop net'],
  'LC-RIG-35': ['washline rigs', 'surf single drop rigs'],
  'LC-ROD-36': ['longstrand', 'longstrand surf rod'],
};

const searchable = text => text.toLowerCase().replace(/[^a-z0-9-]+/g, ' ').trim();
const productNames = new Map(products.map(product => [product.sku,
  [product.sku, product.name, product.name + ' ' + product.sku, ...(aliases[product.sku] ?? [])].map(searchable)]));
const catalogDiscovery = createCatalogDiscovery(products, aliases);
export const discoverCatalogQuestion = catalogDiscovery.question;

function namedProduct(text) {
  const name = searchable(text.replace(/^the\s+/i, ''));
  const matches = products.filter(product => productNames.get(product.sku).includes(name));
  return matches.length === 1 ? matches[0] : undefined;
}

export function citedProductsMatch(text, sources, manifest) {
  const selectedKeys = new Set(sources.map(source => source.key));
  const selectedSkus = new Set(manifest.filter(entry => selectedKeys.has(entry.key)).map(entry => entry.sku));
  const haystack = ' ' + searchable(text) + ' ';
  return [...productNames].every(([sku, names]) =>
    selectedSkus.has(sku) || names.every(name => !haystack.includes(' ' + name + ' ')));
}

export function catalogDetailProduct(text) {
  const question = /^(?:what (?:should i know about|are the specs for) (.+?)|(?:what does|how much does) (.+?) cost|(?:what is the price of|how much is) (.+?)|is (.+?) in stock)[?.!]*$/i.exec(text);
  const subject = question?.slice(1).find(Boolean);
  return subject ? namedProduct(subject) : null;
}

export function citedProductSkus(sources, manifest) {
  const keys = new Set(sources.map(source => source.key));
  return [...new Set(manifest.filter(entry => entry.sku && keys.has(entry.key)).map(entry => entry.sku))].slice(0, 3);
}

export function productFollowUp(text, skus, pending) {
  const included = /^(?:what(?:['’]s| is) included(?: (?:with|in) (.+?))?|what does (.+?) come with|what comes with (.+?))[?.!]*$/i.exec(text);
  const stock = /^(?:is|are) (.+?) in stock[?.!]*$/i.exec(text);
  const attribute = included ? 'included' : stock ? 'stock' : pending;
  if (!attribute) return;
  const explicit = Boolean(included || stock);
  const subject = explicit ? included?.[1] || included?.[2] || included?.[3] || stock?.[1] : text.replace(/[?.!]+$/, '');
  const implicit = !subject || /^(?:it|that|this)(?: (?:kit|item|product))?$/i.test(subject);
  const named = subject ? namedProduct(subject) : undefined;
  const match = !named && !implicit ? catalogDiscovery.identify(subject) : undefined;
  const referredType = explicit && /^(?:the|this|that) (rod|reel)$/i.exec(subject ?? '')?.[1].toLowerCase();
  let candidates = [];
  if (match?.kind === 'category') {
    if (referredType) {
      candidates = match.products.filter(product =>
        skus.includes(product.sku) && searchable(product.name).split(' ').includes(referredType));
    }
    if (stock && !candidates.length) return;
  } else if (match) {
    candidates = match.products.filter(product => explicit || !skus.length || skus.includes(product.sku));
  }
  const product = named ?? (candidates.length === 1 ? candidates[0] : undefined)
    ?? (explicit && implicit && skus.length === 1 ? productBySku.get(skus[0]) : undefined);
  if (!explicit && !product && candidates.length < 2) return;
  const ambiguity = candidates.length > 1 ? { names: candidates.slice(0, 4).map(item => item.name), products: candidates } : undefined;
  return { attribute, product, implicit, ambiguity };
}

export function productAttributeReply(attribute, product, evidence, manifest) {
  const value = attribute === 'included' ? product.includes : product.stock ? 'In stock' : 'Out of stock';
  const document = manifest.find(entry => entry.sku === product.sku);
  const normalized = text => text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!document || !evidence.some(item => item.key === document.key && normalized(item.text).includes(normalized(value)))) return;
  return {
    status: 'answered',
    reply: attribute === 'included' ? product.name + ' includes ' + value : product.name + ' is ' + value.toLowerCase() + ' in the sample catalog.',
    sources: [{ key: document.key, title: document.title, url: document.path }],
  };
}

export function productPriceFromLine(product, text) {
  const line = text.trim().replace(/^[-*]\s+/, '').replace(/^the\s+/i, '');
  const costPrefix = product.name.toLowerCase() + ' costs ';
  const value = line.toLowerCase().startsWith(costPrefix) ? line.slice(costPrefix.length) : line;
  return /^(?:price\s*:?\s*)?(\$\d[\d,]*\.\d{2})\.?$/i.exec(value)?.[1];
}

export function sentences(text) {
  return text.split('\n')
    .filter(line => !line.trimStart().startsWith('#'))
    .flatMap(line => line.replace(/^\s*[-*]\s+/, '').trim().split(/(?<=[.!?])\s+(?=[A-Z0-9$])/))
    .map(sentence => sentence.trim())
    .filter(Boolean);
}

export function verifiedProductPrice(product, evidence, manifest) {
  const price = priceText(product.price);
  const document = manifest.find(entry => entry.sku === product.sku);
  if (!document) return;
  const prices = new Set();
  for (const item of evidence.filter(item => item.key === document.key)) {
    for (const line of sentences(item.text)) {
      const found = productPriceFromLine(product, line);
      if (found) prices.add(found);
    }
  }
  if (prices.size !== 1 || !prices.has(price)) return;
  return { price, document };
}

export function cheapestProductReply(product, evidence, manifest) {
  const verified = verifiedProductPrice(product, evidence, manifest);
  if (!verified) return;
  const { price, document } = verified;
  return {
    status: 'answered',
    reply: 'The lowest-priced match is ' + product.name + ' at ' + price + ' in the sample catalog.',
    sources: [{ key: document.key, title: document.title, url: document.path }],
  };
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
    const actions = previousStoreTurn(turns)?.cartActions;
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
