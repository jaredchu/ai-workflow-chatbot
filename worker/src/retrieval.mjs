import { ChatError } from '../../src/errors.mjs';
import { isStopword, normalize, stem, stemSet, tokenize } from './text.mjs';

// Messages for AI Search: recent completed turns plus the new question, so a follow-up
// keeps its subject. Bounded in count and size.
export function searchMessages(history, text, { historyMessages = 4, maxChars = 600 } = {}) {
  return [...history.slice(-historyMessages), { role: 'user', content: text }]
    .map(({ role, content }) => ({ role, content: content.slice(0, maxChars) }));
}

export async function retrieve(source, messages, catalog, limits, supplemental, primaryOptions = {}) {
  const { maxResults = 4, maxEvidenceChars = 4000 } = limits;
  const { candidateLimit, filters, diverse = false } = primaryOptions;
  const search = async (binding, retrieval) => binding.search({
    messages,
    ai_search_options: { retrieval },
  });
  let primary, custom;
  try {
    const extraSearch = supplemental && search(supplemental.source, { max_num_results: maxResults }).catch(() => undefined);
    const primarySearch = search(source, { max_num_results: candidateLimit ?? maxResults, ...(filters && { filters }) });
    [primary, custom] = await Promise.all([primarySearch, extraSearch]);
  } catch {
    throw new ChatError(503, 'Search is temporarily unavailable. Retry this message.', { retryable: true });
  }
  // Filter each binding's results against its own manifest. Reserve one slot
  // for an approved custom excerpt while keeping the total evidence bounded.
  const extra = supplemental ? normalizeChunks(custom, supplemental.catalog, { ...limits, maxResults: 1 }) : [];
  const evidence = normalizeChunks(primary, catalog, {
    ...limits,
    maxResults: maxResults - extra.length,
    maxEvidenceChars: maxEvidenceChars - (extra[0]?.text.length ?? 0),
    candidateLimit,
    diverse,
  });
  if (extra.length) evidence.push({ ...extra[0], label: `S${evidence.length + 1}` });
  return evidence;
}

// AI Search can add metadata before the extracted article and JSON-LD after it.
function websiteArticle(text) {
  const article = text.replace(/^---\r?\n(?=[A-Za-z][\w-]*:\s)[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  const schema = /(?:^|\r?\n)```json\r?\n([\s\S]*?)\r?\n```\s*$/.exec(article);
  if (!schema) return article;
  try {
    const metadata = JSON.parse(schema[1]);
    if (typeof metadata?.['@context'] === 'string' && /^https?:\/\/schema\.org\/?$/.test(metadata['@context'])) {
      return article.slice(0, schema.index);
    }
  } catch {
    // A fenced JSON example can be part of the article.
  }
  return article;
}

// Keeps only chunks from approved catalog keys. Unknown fields are ignored. Each kept chunk
// gets a per-turn label (S1, S2, ...) that the model must cite.
export function normalizeChunks(result, catalog, {
  maxResults = 4, maxChunkChars = 1200, maxWebsitePolicyChars = 2000, maxEvidenceChars = 4000, candidateLimit, diverse = false,
} = {}) {
  const entries = new Map(catalog.flatMap(entry => [entry.key, ...(entry.aliases ?? [])].map(key => [key, entry])));
  const chunks = Array.isArray(result?.chunks) ? result.chunks : [];
  const first = [];
  const repeats = [];
  const seenChunks = new Set();
  const seenProducts = new Set();
  for (const chunk of chunks.slice(0, candidateLimit ?? chunks.length)) {
    const key = chunk?.item?.key;
    const id = chunk?.id;
    if (typeof key !== 'string' || !entries.has(key)) continue;
    if ((typeof id !== 'string' && typeof id !== 'number') || seenChunks.has(String(id))) continue;
    if (typeof chunk.text !== 'string') continue;
    const entry = entries.get(key);
    const website = entry.aliases?.includes(key);
    const content = website ? websiteArticle(chunk.text.trim()) : chunk.text;
    const maxChars = website && entry.policy ? maxWebsitePolicyChars : maxChunkChars;
    const text = content.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxChars);
    if (!text) continue;
    seenChunks.add(String(id));
    const target = diverse && entry.sku && seenProducts.has(entry.key) ? repeats : first;
    target.push({ chunkId: String(id), key: entry.key, title: entry.title, text });
    if (entry.sku) seenProducts.add(entry.key);
    if (first.length >= maxResults) break;
  }
  const evidence = [];
  let remaining = maxEvidenceChars;
  for (const item of [...first, ...repeats].slice(0, maxResults)) {
    if (remaining <= 0) break;
    const text = item.text.slice(0, remaining);
    remaining -= text.length;
    evidence.push({ label: `S${evidence.length + 1}`, ...item, text });
  }
  return evidence;
}

const prepared = new WeakMap();

function prepare(domain) {
  let ready = prepared.get(domain);
  if (!ready) {
    const synonyms = new Map();
    for (const [word, expansions] of Object.entries(domain.synonyms ?? {})) {
      synonyms.set(stem(normalize(word)), expansions.map(term => stem(normalize(term))));
    }
    ready = { synonyms, ignored: stemSet(domain.ignoredSearchTerms ?? []) };
    prepared.set(domain, ready);
  }
  return ready;
}

export function searchTerms(text, domain) {
  const { synonyms, ignored } = prepare(domain);
  const terms = new Set();
  for (const word of tokenize(text)) {
    for (const term of synonyms.get(word) ?? []) terms.add(term);
    if (!isStopword(word) && !ignored.has(word)) terms.add(word);
  }
  return terms;
}

// The latest user message weighs 2 and earlier user messages weigh 1.
export function queryWeights(messages, domain) {
  const weights = new Map();
  const users = messages.filter(message => message.role === 'user');
  users.forEach((message, index) => {
    const weight = index === users.length - 1 ? 2 : 1;
    for (const term of searchTerms(message.content, domain)) {
      weights.set(term, Math.max(weights.get(term) ?? 0, weight));
    }
  });
  return weights;
}

export function score(tokens, weights) {
  let total = 0;
  for (const [term, weight] of weights) if (tokens.has(term)) total += weight;
  return total;
}

// Splits a Markdown file into "## " sections. Each chunk keeps the document title.
export function sections(markdown) {
  const title = /^# (.+)$/m.exec(markdown)?.[1]?.trim() ?? '';
  const parts = markdown.split(/^## /m).slice(1);
  return parts.map(part => {
    const [heading, ...body] = part.split('\n');
    return `# ${title}\n## ${heading.trim()}\n${body.join('\n').trim()}`;
  });
}

// Deterministic keyword retriever over the same public Markdown files that AI Search
// indexes. It implements the binding's search() shape, so the rest of the app cannot tell
// the difference.
export function createFixtureSearch(assets, catalog, domain, { minScore = 2 } = {}) {
  let index;
  async function load() {
    const documents = [];
    for (const entry of catalog) {
      let markdown = entry.markdown;
      if (!markdown) {
        const response = await assets.fetch(new Request(new URL(entry.path, 'https://assets.local')));
        if (!response.ok) throw new Error(`Missing catalog file ${entry.path}`);
        markdown = await response.text();
      }
      sections(markdown).forEach((text, position) => {
        documents.push({ id: `${entry.key}#${position + 1}`, key: entry.key, text, tokens: new Set(tokenize(text)) });
      });
    }
    return documents;
  }
  return {
    async search({ messages, ai_search_options: options } = {}) {
      index ??= load().catch(error => { index = undefined; throw error; });
      const documents = await index;
      const weights = queryWeights(Array.isArray(messages) ? messages : [], domain);
      const max = options?.retrieval?.max_num_results ?? 4;
      const ranked = documents
        .map(document => ({ document, score: score(document.tokens, weights) }))
        .filter(item => item.score >= minScore)
        .sort((a, b) => b.score - a.score);
      return {
        chunks: ranked.slice(0, max).map(({ document, score: value }) => ({
          id: document.id, text: document.text, score: value, item: { key: document.key },
        })),
      };
    },
  };
}
