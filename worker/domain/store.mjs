import { priceText, productBySku, productMarkdown, products } from '../public/store/catalog.mjs';
import { shopPages } from '../public/store/shop-pages.mjs';
import { createCatalogDiscovery } from './catalog-discovery.mjs';
import { domain } from './scope.mjs';

export const storeDomain = {
  ...domain,
  purpose: 'choosing tackle and understanding Lantern Cove’s sample shop policies',
  samplePrompts: ['Tell me about the Bank Bass Spinning Kit.', 'Which 20 lb line should I buy for pier fishing?'],
  blockedPatterns: [...(domain.blockedPatterns ?? []),
    /^(?:(?:please|(?:can|could|would) you)\s+)*(?:solve|calculate)\b[^.!?\n]{0,40}(?:\bmath(?:ematics)?\b|\d)/i],
  messages: {
    ...domain.messages,
    refuse: 'I can chat and help with the shop. Tell me what you’re fishing for, or ask me about shipping or returns.',
    fallback: 'I couldn’t find that in the shop information. A product name or a bit more detail might help.',
  },
};

export function lanternCoveAdvisorEnabled(env) {
  return env.STOREFRONT === 'true' && env.LANTERN_COVE_ADVISOR !== 'false';
}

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
  return ['# ' + data.name, '## Overview', data.name + ' costs ' + priceText(Math.round(Number(data.offers.price) * 100)) + '.',
    data.description, 'SKU: ' + data.sku,
    data.offers.availability.endsWith('/InStock') ? 'Availability: In stock.' : 'Availability: Out of stock.',
    '## Specifications', ...facts, '## Source', 'Product page: ' + href].join('\n') + '\n';
}

const policyQuestions = [
  ['privacy', /^cookies?[?.!]*$|\b(?:privacy|personal data|personal information|browser cookies?|use cookies?|cookies? on (?:this|the) site|chat history|delete (?:my )?(?:chat|data)|stor(?:e|ed|es|ing) (?:my )?(?:chats?|messages?))\b/i],
  ['returns', /\b(?:return policy|returns?|refunds?|exchanges?|warranty|damaged (?:item|order))\b/i],
  ['shipping', /\b(?:ship(?:ping|ped|s)?|deliver(?:y|ies|ed)?|tracking|dispatch(?:ed)?|mail(?:ed|ing)? (?:it |(?:my|the) order )?to)\b/i],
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
  const aliasesFor = path => base ? [base + path, base + (path.endsWith('/') ? path.slice(0, -1) : path + '/')] : [];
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
  'LC-NET-34': ['rail reach net', 'pier drop net', 'drop net'],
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
  const exact = products.filter(product => productNames.get(product.sku).includes(name));
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const match = catalogDiscovery.identify(text);
  return match?.exact && match.kind === 'product' ? match.products[0] : undefined;
}

export function citedProductsMatch(text, sources, manifest) {
  const selectedKeys = new Set(sources.map(source => source.key));
  const selectedSkus = new Set(manifest.filter(entry => selectedKeys.has(entry.key)).map(entry => entry.sku));
  const haystack = ' ' + searchable(text) + ' ';
  return [...productNames].every(([sku, names]) =>
    selectedSkus.has(sku) || names.every(name => !haystack.includes(' ' + name + ' ')));
}

const productDetailQuestions = [
  ['price', /^(?:(?:what does|how much does) (.+?) cost|(?:what is the price of|how much is) (.+?))[?.!]*$/i],
  ['specs', /^what are the specs for (.+?)[?.!]*$/i],
  ['overview', /^what should i know about (.+?)[?.!]*$/i],
];

function productDetailQuestion(text) {
  for (const [kind, pattern] of productDetailQuestions) {
    const match = pattern.exec(text);
    if (match) return { kind, subject: match[1] ?? match[2] };
  }
}

export function catalogDetailProduct(text) {
  const stock = /^is (.+?) in stock[?.!]*$/i.exec(text);
  const browsing = /^i(?:['’]m| am) (?:browsing|looking at|considering) (.+?)[.!]\s+what (?:kind of [^.!?]+? is (?:it|(?:this|that) (?:kit|product)) (?:intended|designed) for|can i use it for)[?.!]*$/i.exec(text);
  const subject = productDetailQuestion(text)?.subject ?? stock?.[1] ?? browsing?.[1];
  return subject ? namedProduct(subject) : null;
}

export function citedProductSkus(sources, manifest) {
  const keys = new Set(sources.map(source => source.key));
  return [...new Set(manifest.filter(entry => entry.sku && keys.has(entry.key)).map(entry => entry.sku))].slice(0, 3);
}

function productAttributeQuestion(text) {
  const included = /^(?:what(?:['’]s| is) included(?: (?:with|in) (.+?))?|what does (.+?) come with|what comes with (.+?))[?.!]*$/i.exec(text);
  const stock = /^(?:is|are) (.+?) (?:in stock|available(?: (?:for purchase|to buy))?(?: (?:right now|now|today))?)[?.!]*$/i.exec(text);
  if (included) return { kind: 'included', subject: included.slice(1).find(Boolean) };
  if (stock) return { kind: 'stock', subject: stock[1] };
}

export function exactProductLookup(text, product, pendingAttribute) {
  const attribute = productAttributeQuestion(text);
  const detail = productDetailQuestion(text);
  const overview = /^(?:(?:can|could) you )?(?:tell me about|show me) (.+?)[?.!]*$/i.exec(text);
  const subject = attribute?.subject ?? detail?.subject ?? overview?.[1] ?? text.replace(/[?.!]+$/, '');
  const identity = subject.replace(/^the\s+/i, '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (identity === product.sku.toLowerCase() || identity === product.name.toLowerCase()) {
    return attribute?.kind ?? detail?.kind ?? pendingAttribute ?? 'overview';
  }
}

export function productFollowUp(text, skus, pending) {
  const question = productAttributeQuestion(text);
  const attribute = question?.kind ?? pending;
  if (!attribute) return;
  const explicit = Boolean(question);
  const subject = question ? question.subject : text.replace(/[?.!]+$/, '');
  const implicit = !subject || /^(?:it|that|this)(?: (?:kit|item|product))?$/i.test(subject);
  const named = subject ? namedProduct(subject) : undefined;
  const match = !named && !implicit ? catalogDiscovery.identify(subject) : undefined;
  let candidates = [];
  if (question?.kind === 'stock' && /^is\s/i.test(text) && !named && !implicit) {
    const type = searchable(subject).replace(/^(?:the|this|that|a|an|any|some)\s+/, '');
    const typed = products.filter(product => product.types?.includes(type));
    const family = catalogDiscovery.identify(type);
    candidates = typed.length ? typed : family?.kind === 'category' ? family.products : [];
    const cited = candidates.filter(product => skus.includes(product.sku));
    if (cited.length) candidates = cited;
  }
  if (match?.kind === 'category') {
    if (question?.kind === 'stock' && !candidates.length) return;
  } else if (match) {
    if (!candidates.length) candidates = match.products.filter(product => explicit || !skus.length || skus.includes(product.sku));
  }
  const product = named ?? (candidates.length === 1 ? candidates[0] : undefined)
    ?? (explicit && implicit && skus.length === 1 ? productBySku.get(skus[0]) : undefined);
  if (!explicit && !product && candidates.length < 2) return;
  const ambiguity = candidates.length > 1 ? { names: candidates.slice(0, 4).map(item => item.name), products: candidates } : undefined;
  return { attribute, product, implicit, ambiguity };
}

export function productAttributeQuery(attribute) {
  return attribute === 'included' ? 'In the package. What is included?' : 'Availability. Is it in stock?';
}

const calendarDate = String.raw`(?:\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}(?:/\d{2,4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,\s*\d{4})?)`;
const weekday = String.raw`(?:(?:last|this|next)\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day`;
const dayPart = '(?:morning|afternoon|evening)';
const timeZone = String.raw`(?:[ecmp](?:[sd])?t|utc|gmt|[+-]\d{2}:?\d{2})`;
const clockTime = String.raw`(?:\d{1,2}:\d{2}(?:\s*[ap]m)?|\d{1,2}\s*[ap]m)(?:\s+(?:${timeZone}|\(${timeZone}\)))?`;
const stockDay = String.raw`(?:${weekday}(?:(?:,\s*|\s+)${calendarDate}|\s+${dayPart})?|${calendarDate}|(?:this|yesterday|tomorrow)\s+${dayPart}|today|tomorrow|yesterday)`;
const stockDate = String.raw`(?:${stockDay}(?:(?:,\s*|\s+)(?:at\s+)?${clockTime})?|${clockTime}(?:(?:,\s*|\s+)(?:on\s+)?${stockDay})?)`;
const stockUpdate = /^(?:as of|effective|updated(?: on)?)\s+/;
const stockDatePrefix = new RegExp(String.raw`^${stockDate}(?:\s*[:,]\s*|\s+)`);
const otherStockDate = /^.+?(?:,|(?<!\d):(?!\d))\s*(?:\d{4},\s*)?/;
const abbreviatedMonth = /\b(jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.(?=\s+\d{1,2}\b)/gi;
const dottedMeridiem = /(\d{1,2}(?::\d{2})?)\s*([ap])\.m\./gi;
const normalizeFact = text => text.toLowerCase().replace(/\s+/g, ' ').trim();
const stockIdentities = new Map(products.flatMap(product => {
  const sku = product.sku.toLowerCase();
  return [[normalizeFact(product.name).replace(/^the\s+/, ''), sku], [sku, sku]];
}));
const stockIdentity = '(?:' + [...stockIdentities.keys()].sort((a, b) => b.length - a.length)
  .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')';
const skuPrefix = String.raw`\bsku(?:\s*:\s*|\s+)`;
const skuLabel = skuPrefix + String.raw`([\w-]+)`;
const leadingSku = new RegExp('^' + skuLabel + '\\b');
const leadingIdentity = new RegExp(String.raw`^(${stockIdentity})(?![\w-])`);
const stockMention = new RegExp(String.raw`(?<![\w-])(${stockIdentity})(?![\w-])`, 'g');
const trailingSku = new RegExp(String.raw`(?:^\s*|\s*[·;]\s*)${skuLabel}[.!?]?$`);
const availabilityQualifier = /^(?:\s+(?:until|through|as of)\b[^,;.!?]+?)?\s+for\s+(.+)/;
const pronounSubject = String.raw`(?:(?:this |these )?(?:items?|products?)|it|they|this|these)\b`;
const stockPronoun = new RegExp('^' + pronounSubject);
const nextStockSubject = String.raw`(?:the\s+)?(?:${stockIdentity}(?![\w-])|sku\b|${pronounSubject})`;
const stockClauseBoundary = new RegExp(
  String.raw`\s*;(?!\s*${skuPrefix}[\w-]+[.!?]?$)\s*|,?\s+(?:but|whereas|while)\s+|(?:[:,]\s*|\s*[-–—]\s*)(?=(?:please\s+)?(?:try|see|consider|shop|ask|order|choose|use|look\s+for)\s)`,
);
const stockConjunction = new RegExp(String.raw`(?:,\s*(?:and\s+)?|\s+and\s+)(?=${nextStockSubject})`);
const stockCopula = /^(?:\s*[:–—]\s*|\s+-\s+|\s+(?:(isn['’]t|aren['’]t)|is|are)\s+|['’](?:s|re)\s+)/;
const stockStatus = /^(?:availability:\s*)?(?:(?:currently|temporarily|now|all|both|still)\s+)*(in stock|out of stock|not (?:currently )?(?:in stock|available)|no longer (?:in stock|available)|sold out|unavailable)\b(.*)$/;
const pageProductPronoun = /^(?:this|these|items?|products?)\b/;
const listingStatus = /^(?:on sale|featured|listed|also (?:sold|listed|available))\b/;
const alternativeIntroduction = /^(?:we|our shop|the shop)\s+(?:also\s+)?(?:sell|carry|offer|stock)\b/;

function stockSubject(text) {
  const statement = text.replace(/^the\s+/, '');
  const sku = leadingSku.exec(statement);
  if (sku) return { sku: sku[1], rest: statement.slice(sku[0].length) };
  const identity = leadingIdentity.exec(statement);
  if (identity) return { sku: stockIdentities.get(identity[1]), rest: statement.slice(identity[0].length) };
}

function stockStatement(clause) {
  const update = stockUpdate.exec(clause);
  if (!update) return clause;
  const rest = clause.slice(update[0].length);
  const date = stockDatePrefix.exec(rest);
  if (date) return rest.slice(date[0].length);
  const label = otherStockDate.exec(rest);
  const firstProduct = [...rest.matchAll(stockMention)][0];
  if (firstProduct && !label) {
    const named = rest.slice(firstProduct.index);
    const subject = stockSubject(named);
    if (subject && stockStatus.test(afterStockSubject(subject.rest))) return named;
  }
  if (!label) return clause;
  // A colon can end a product label rather than the time prefix.
  return rest.slice(firstProduct && firstProduct.index < label[0].length ? firstProduct.index : label[0].length);
}

function afterStockSubject(text) {
  const verb = stockCopula.exec(text);
  return verb ? (verb[1] ? 'not ' : '') + text.slice(verb[0].length) : text;
}

function hasStockPredicate(statement) {
  const subject = stockSubject(statement);
  const pronoun = !subject && stockPronoun.exec(statement);
  const predicate = subject?.rest ?? (pronoun ? statement.slice(pronoun[0].length) : '');
  return stockStatus.test(afterStockSubject(predicate));
}

function* stockClauses(line) {
  for (const clause of normalizeFact(line).split(stockClauseBoundary)) {
    const updated = stockStatement(clause).replace(/^both\s+/, '');
    let parts = updated.split(stockConjunction);
    if (alternativeIntroduction.test(updated)) {
      // A coordinated availability clause can follow the list of introduced products.
      const firstStatus = parts.findIndex((part, index) => index > 0 && hasStockPredicate(part));
      const end = firstStatus < 0 ? parts.length : firstStatus;
      yield { statement: parts.slice(0, end).join(' '), subjectSkus: [] };
      parts = parts.slice(end);
    }
    const group = [];
    for (const part of parts) {
      const statement = part.replace(/^the\s+/, '');
      const subject = stockSubject(statement);
      if (subject) group.push(subject.sku);
      if (subject && /^[.!?\s]*$/.test(subject.rest)) continue;
      yield { statement, subject, subjectSkus: group.splice(0) };
    }
  }
}

function excerptStockStates(text, requestedSku) {
  const states = [];
  let antecedents = [requestedSku];
  let productDetails = false;
  const lines = text.replace(abbreviatedMonth, '$1').replace(dottedMeridiem, '$1 $2m').split('\n');
  for (const rawLine of lines) {
    const markdownLine = rawLine.trim();
    if (!markdownLine) continue;
    if (/^#/.test(markdownLine)) {
      antecedents = [requestedSku];
      productDetails = /^#{2,}\s+(?:about this product|specifications|in the package|on the water)\b/i.test(markdownLine);
      continue;
    }
    const descriptive = productDetails || /^[-*]\s+/.test(markdownLine);
    for (const line of sentences(markdownLine)) {
      for (const { statement, subject, subjectSkus } of stockClauses(line)) {
        if (/^availability\s*:/.test(statement)) antecedents = [requestedSku];
        const pronoun = !subject && stockPronoun.exec(statement);
        const status = subject ? afterStockSubject(subject.rest)
          : pronoun ? afterStockSubject(statement.slice(pronoun[0].length)) : statement;
        const match = stockStatus.exec(status);
        if (subjectSkus.length && (!descriptive || match || listingStatus.test(status))) antecedents = subjectSkus;
        if (!match) {
          if (!subject && alternativeIntroduction.test(statement)) {
            const mentioned = new Set([...statement.matchAll(stockMention)].map(([, name]) => stockIdentities.get(name)));
            if (mentioned.size) antecedents = [...mentioned];
          }
          continue;
        }
        const [, wording, continuation] = match;
        const skuSuffix = trailingSku.exec(continuation);
        const forProduct = availabilityQualifier.exec(continuation)?.[1];
        const scopedSku = (forProduct && stockSubject(forProduct)?.sku) || skuSuffix?.[1];
        const implicitSkus = pronoun && !pageProductPronoun.test(pronoun[0]) ? antecedents : [requestedSku];
        const matching = subjectSkus.length ? subjectSkus.includes(requestedSku)
          : scopedSku ? scopedSku === requestedSku : implicitSkus.includes(requestedSku);
        if (scopedSku && !subject) antecedents = [scopedSku];
        if (!matching) continue;
        const positive = wording === 'in stock';
        if (positive && scopedSku && scopedSku !== requestedSku) continue;
        const statusTail = skuSuffix ? continuation.slice(0, skuSuffix.index) : continuation;
        if (!positive || !/[^.\s!?]/.test(statusTail)) states.push(positive ? 'in stock' : 'out of stock');
      }
    }
  }
  return states;
}

export function productAttributeReply(attribute, product, evidence, manifest) {
  const value = attribute === 'included' ? product.includes : product.stock ? 'In stock' : 'Out of stock';
  const document = manifest.find(entry => entry.sku === product.sku);
  if (!document) return;
  const excerpts = evidence.filter(item => item.key === document.key).map(item => item.text);
  if (attribute === 'included') {
    if (!excerpts.some(text => normalizeFact(text).includes(normalizeFact(value)))) return;
  } else {
    const states = excerpts.flatMap(text => excerptStockStates(text, product.sku.toLowerCase()));
    if (!states.length || states.some(state => state !== value.toLowerCase())) return;
  }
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
  const amount = /^(?:price\s*:?\s*)?\$((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})\.?$/i.exec(value)?.[1];
  if (!amount) return;
  const cents = Math.round(Number(amount.replaceAll(',', '')) * 100);
  if (Number.isSafeInteger(cents)) return priceText(cents);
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

function priceReply(verified, reply) {
  if (!verified) return;
  const { price, document } = verified;
  return {
    status: 'answered',
    reply: reply(price),
    sources: [{ key: document.key, title: document.title, url: document.path }],
  };
}

export function productPriceReply(product, evidence, manifest) {
  return priceReply(verifiedProductPrice(product, evidence, manifest),
    price => `The ${product.name} costs ${price} in the sample catalog.`);
}

export function cheapestProductReply(product, evidence, manifest) {
  return priceReply(verifiedProductPrice(product, evidence, manifest),
    price => `The lowest-priced match is ${product.name} at ${price} in the sample catalog.`);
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
    return clarify('Which product and quantity should I add? Tell me the full product name and how many you want.');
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
