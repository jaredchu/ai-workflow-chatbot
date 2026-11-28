// Match the complete shopping subject. A word elsewhere in a message does not
// authorize catalog search, and a shared shorthand never selects the first SKU.
const normalize = text => text.toLowerCase().replaceAll('&', ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const singular = word => word.replace(/([^s])s$/, '$1');
const subjectKey = text => singular(normalize(text));

const subjects = [
  /^(?:do you (?:sell|have|carry|stock)|can i (?:buy|get)|what (?:do you (?:sell|carry)|can you show me) (?:for|in))\s+(.+)$/i,
  /^(?:(?:(?:can|could) you )?(?:tell me about|show me)|i(?:['’]m| am) looking for)\s+(.+)$/i,
  /^any\s+(.+?)(?:\s+options)?$/i,
  /^is\s+(.+?)\s+any good$/i,
  /^(?:is|are)\s+(.+?)\s+in stock$/i,
  /^(?:(?:what|how much) does (.+?) cost|(?:what is the price of|how much is) (.+?))[?.!]*$/i,
];
const continuation = /^(?:(?:what|how) about|and)\s+(.+)$/i;
const generic = new Set([
  'and', 'for', 'kit', 'combo', 'set', 'pack', 'starter', 'fishing', 'tackle', 'bank', 'pier', 'surf', 'saltwater', 'spinning',
  'fish', 'bass', 'trout', 'panfish', 'creek', 'pond', 'river', 'shore', 'beach', 'foot',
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

export function createCatalogDiscovery(products, aliases = {}) {
  const exact = new Map();
  const categories = new Map();
  const categoryParts = new Map();
  const shorthand = new Map();

  for (const product of products) {
    const names = [product.name, ...(aliases[product.sku] ?? [])].map(normalize);
    for (const name of [normalize(product.sku), ...names]) add(exact, singular(name), product);
    add(categories, subjectKey(product.category), product);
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
    const name = subjectKey(text).replace(/^(?:any|the|a|an|some)\s+/, '');
    if (exact.has(name)) {
      const products = [...exact.get(name)];
      return { ...result(products.length === 1 ? 'product' : 'ambiguous', products), exact: true };
    }
    const category = categories.get(name) ?? categoryParts.get(name);
    if (category) return result('category', [...category]);
    const candidates = shorthand.get(name);
    if (candidates) return result(candidates.size === 1 ? 'product' : 'ambiguous', [...candidates]);
  }

  function question(text) {
    const query = text.trim().replace(/[?.!]+$/, '');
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
