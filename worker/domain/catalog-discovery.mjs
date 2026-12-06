// Match the complete shopping subject. A word elsewhere in a message does not
// authorize catalog search, and a shared shorthand never selects the first SKU.
const normalize = text => text.toLowerCase().replaceAll('&', ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const singular = word => word.replace(/([^s])s$/, '$1');
const subjectKey = text => singular(normalize(text));
const productSubject = text => subjectKey(text).replace(/^(?:any|the|a|an|some)\s+/, '');

const subjects = [
  /^(?:do you (?:sell|have|carry|stock)|can i (?:buy|get)|what (?:do you (?:sell|carry)|can you show me) (?:for|in))\s+(.+)$/i,
  /^(?:(?:(?:can|could) you )?(?:tell me about|show me)|i(?:['’]m| am) looking for)\s+(.+)$/i,
  /^any\s+(.+?)(?:\s+options)?$/i,
  /^is\s+(.+?)\s+any good$/i,
  /^(?:is|are)\s+(.+?)\s+in stock$/i,
  /^(?:(?:what|how much) does (.+?) cost|(?:what is the price of|how much is) (.+?))[?.!]*$/i,
];
const continuation = /^(?:(?:what|how) about|and)\s+(.+)$/i;
const compare = /^(?:compare\s+|what(?:['’]s| is) the difference between\s+)(.+)$/i;
const versus = /\s+(?:versus|vs\.?)\s+/i;
const cheapest = /^(?:(?:what(?:['’]s| is)|which is)\s+)?(?:the\s+)?(?:cheapest|lowest[- ]priced|least expensive)(?:\s+(.+))?$/i;
const generic = new Set([
  'and', 'for', 'kit', 'combo', 'set', 'pack', 'starter', 'fishing', 'tackle', 'bank', 'pier', 'surf', 'saltwater', 'spinning',
  'fish', 'bass', 'trout', 'panfish', 'whiting', 'flounder', 'drum', 'creek', 'pond', 'river', 'shore', 'beach', 'foot',
]);

function add(index, term, product) {
  if (!term) return;
  const matches = index.get(term);
  if (matches) matches.add(product);
  else index.set(term, new Set([product]));
}

function result(kind, products) {
  const names = products.slice(0, 4).map(product => product.name);
  return { kind, products, names };
}

export function lowestPricedProduct(products) {
  return products.reduce((lowest, product) => !lowest || product.price < lowest.price ? product : lowest, undefined);
}

export function createCatalogDiscovery(products, aliases = {}) {
  const exact = new Map();
  const categories = new Map();
  const categoryParts = new Map();
  const types = new Map();
  const shorthand = new Map();

  for (const product of products) {
    const names = [product.name, ...(aliases[product.sku] ?? [])].map(normalize);
    for (const name of [normalize(product.sku), ...names]) add(exact, singular(name), product);
    add(categories, subjectKey(product.category), product);
    for (const type of product.types ?? []) add(types, subjectKey(type), product);
    const parts = normalize(product.category).split(' and ');
    if (parts.length > 1) {
      for (const part of parts) add(categoryParts, singular(part), product);
    }
    for (const name of names) {
      for (const token of name.split(' ').map(singular)) {
        if (/^[a-z]{3,}$/.test(token) && !generic.has(token)) add(shorthand, token, product);
      }
    }
  }

  function identify(text) {
    const name = productSubject(text);
    if (exact.has(name)) {
      const products = [...exact.get(name)];
      return { ...result(products.length === 1 ? 'product' : 'ambiguous', products), exact: true };
    }
    const category = categories.get(name) ?? categoryParts.get(name);
    if (category) return result('category', [...category]);
    const candidates = shorthand.get(name);
    if (candidates) return result(candidates.size === 1 ? 'product' : 'ambiguous', [...candidates]);
  }

  function comparison(query) {
    const explicit = compare.exec(query)?.[1];
    if (!explicit && !versus.test(query)) return;
    const subjects = explicit ? explicit.split(/\s+(?:and|with|versus|vs\.?)\s+/i, 3) : query.split(versus, 3);
    const matches = subjects.map(identify);
    if (!matches.some(Boolean)) return;
    const items = matches.filter(item => item?.kind === 'product').map(item => item.products[0]);
    if (subjects.length === 2 && items.length === 2 && items[0].sku !== items[1].sku) {
      return result('comparison', items);
    }
    const choices = matches.find(item => item?.kind === 'ambiguous');
    return choices ?? result('compare-clarify', []);
  }

  function lowestPrice(query) {
    const request = query.replace(/\s+for\s+(?:this (?:same )?setup|that pier)$/i, '');
    const leading = cheapest.exec(request);
    const trailing = /^which\s+(.+?)\s+(?:is\s+(?:the\s+)?cheapest|would\s+cost\s+(?:me\s+)?the\s+least)$/i.exec(request);
    if (!leading && !trailing) return;
    const scope = (leading?.[1] ?? trailing?.[1] ?? '')
      .replace(/^(?:options?|items?|products?)\s+(?:in|from)\s+(?:the\s+)?/i, '')
      .replace(/(?:^|\s+)(?:options?|items?|products?|one)$/i, '');
    if (!scope) return result('cheapest-clarify', []);
    const subject = productSubject(scope);
    const group = identify(scope);
    // Type labels identify a family explicitly. Shared shorthands such as
    // "Dockside" still need clarification unless declared as a type.
    const family = types.get(subject) ?? categories.get(subject) ?? categoryParts.get(subject);
    if (!family && group?.kind === 'ambiguous') return group;
    const candidates = family ? [...family] : group?.products ?? [];
    if (!candidates.length) return result('cheapest-clarify', []);
    return { ...result('cheapest', [lowestPricedProduct(candidates)]), candidates };
  }

  function question(text) {
    const query = text.trim().replace(/[?.!]+$/, '');
    const planned = comparison(query) ?? lowestPrice(query);
    if (planned) return planned;
    const bare = identify(query);
    if (bare) return { ...bare, contextual: !bare.exact };
    const contextual = continuation.exec(query);
    const subject = contextual?.[1] ?? subjects.map(pattern => pattern.exec(query)?.slice(1).find(Boolean)).find(Boolean);
    const candidate = subject && identify(subject);
    return candidate ? { ...candidate, contextual: Boolean(contextual) } : undefined;
  }

  return { identify, question };
}

export function discoveryClarification({ names }) {
  return 'Which product did you mean? I found ' + new Intl.ListFormat('en', { type: 'disjunction' }).format(names) + '.';
}
