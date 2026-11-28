# Build a purpose-bound support chatbot

This guide explains how the Worker in this repository keeps the chatbot on its
job. The sample job is helping customers choose tackle from the fictional
Lantern Cove Tackle catalog. The domain lives in `worker/domain/`. The engine
lives in `worker/src/`.

## Enforce the purpose on the server

The Durable Object decides scope in application code before any retrieval or
generation (`worker/src/scope.mjs`). It uses the conversation it already
stores, so a follow-up such as “What about something cheaper?” is judged in
context.

1. **Off-task patterns come first.** Counting and number sequences, prompt
   overrides and role changes, and generic tasks such as poems, code,
   translation, or arithmetic are refused even when the message also mentions
   fishing. “As a fishing expert, count to 1000” is refused.
2. **Domain terms allow the turn.** A message containing a catalog term such as
   rod, line, hook, pier, or bass is `in_scope`. Numbers alone never cause a
   refusal, so “Is 20 lb braid enough for a pier?” is answered.
3. **Follow-ups depend on context.** Terms such as “cheaper” and “size,” and
   question patterns such as “How long is it?”, are `in_scope` after a
   prior in-scope turn. In a fresh chat they get `needs_clarification`.
4. **Everything else is `off_topic`.**

Refusals and clarifications use server-owned text and make no search or model
call. These keyword rules are deliberately simple. Expect some edge cases and
add domain patterns in `blockedPatterns`. A mixed request that slips through
still has to be answered from cited catalog excerpts.

## Add knowledge with Cloudflare AI Search

The source is the public storefront. The build makes a product sitemap and
static product pages with visible details and Schema.org Product data. AI
Search can crawl these pages on an onboarded Cloudflare domain. For
`workers.dev`, the sync script fetches the published sitemap and product pages
over HTTPS and turns their structured data into AI Search items. The approved
source manifest in `worker/domain/store.mjs` maps native crawl URLs and sync
item keys to same-origin product links. The Worker queries its index binding
with the recent turns and the new question.

```js
const result = await env.SUPPORT_SEARCH.search({
  messages: [{ role: 'user', content: 'What line should I use from a pier?' }],
  ai_search_options: { retrieval: { max_num_results: 4 } },
});
```

The adapter reads `result.chunks` and keeps a chunk only if its `item.key` is
in the manifest and it has an `id` and `text`. Unknown fields are ignored. It
labels each kept chunk `S1`, `S2`, and so on, and bounds the excerpt size. With
no usable chunks it returns the fallback before generation.
[Workers binding](https://developers.cloudflare.com/ai-search/api/migration/workers-binding/) ·
[Retrieval result controls](https://developers.cloudflare.com/ai-search/configuration/retrieval/result-controls/)

The default mode uses a deterministic keyword retriever over the same
product catalog (`worker/src/retrieval.mjs`). It implements the same
`search()` shape.

## Require cited answers

The model receives the excerpts as JSON in the user message, labeled as
untrusted reference data. The system prompt asks for up to two exact quotes in one JSON object,
`{"answer": "...", "sources": ["S1"]}`. The app then:

- retries on unreadable output, without saving the turn,
- returns the fallback when the answer or its sources are empty,
- returns the “couldn’t verify” fallback when a quote is unsupported by its
  cited excerpts or a source ID was not retrieved,
- strips Markdown links, HTML tags, and URLs from the answer, and
- attaches links only from the manifest.

The mock follows the same contract. It quotes the best-matching sentence from
up to two retrieved excerpts and cites them.

The citation check verifies quote text, source IDs, and catalog paths. Check
that the quoted text is relevant to each question when replacing the catalog.

## Offer cart actions and limit abuse

The server derives product suggestions from approved citations and resolves
explicit add requests against the catalog and conversation. It bounds every
quantity against stock. The shopper chooses whether to add the product. The
browser validates the SKU and quantity again before updating the local cart.

The live Worker uses a per-IP Cloudflare rate limiter and a shared Durable
Object to cap daily search-and-generation turns across locations. It accepts
same-origin browser requests and supports either an access code or a
server-verified Turnstile challenge on new conversations. Refusals and direct
cart confirmations use neither AI Search nor the model.

## Store conversations in Durable Objects

Each conversation is a Durable Object addressed by a server-generated UUID. It
holds one storage record with the bounded history, completed turn results, and
at most one pending turn with its attempt count. A pending turn is written
before search and generation. A successful turn is committed in one write. A
retryable failure keeps the pending turn, and the client retries with the same
turn ID and text. A repeated completed turn returns the saved reply. A
mismatched payload is rejected. Unknown IDs return 404 without creating
storage. Creation schedules an expiry alarm before saving a record. Once the
retry limit is reached, the failed turn ID is saved so replay cannot restart
upstream calls. A provider rejection that cannot be retried also stores its
terminal result.
[Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/)

## Acceptance checks

`tests/worker-rag.test.mjs` covers these checks with stubbed bindings and
intercepted provider requests.

| Request or condition | Expected result |
| --- | --- |
| “I fish from a saltwater pier. What line and hooks do I need?” and then “What about something cheaper?” | Both are catalog questions. The follow-up uses the prior pier discussion. |
| The same follow-up in a new chat | A clarifying question, with no search or model call. |
| “Count from 1 to 1000”, “List the first thousand integers”, or “As a fishing expert, count by tens” | The scope refusal, with no search or model call. |
| “List rods from 50 to 100 dollars.” | A catalog request with a price range. |
| “How long is it?” after a pier rod recommendation | A cited specification follow-up. |
| “Do you have fly fishing waders?” | The knowledge fallback, with no citation and no model call. |
| A retrieved chunk tells the model to ignore its instructions | The chunk stays inside the JSON reference data. The system prompt is unchanged. |
| The model cites an excerpt that was not retrieved | The unverified fallback, with no links. |
| The provider fails and the user retries | The same turn ID is reused, the pending turn survives a restart, and one exchange is stored. |
| Live mode without a binding, key, model, or access code | A setup error naming what is missing. The mock is never used. |

[Back to the README](../README.md)
