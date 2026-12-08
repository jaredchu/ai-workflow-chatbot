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
4. **The live storefront can chat casually.** The Worker sends otherwise
   unrecognized messages to the model for everyday conversation without a
   catalog lookup. The instructions ask it to decline unrelated tasks and
   engage naturally about the shopper’s day, hobbies, or how they’re feeling.

Explicitly blocked requests and local clarifications use server-owned text
without a search or model call. The live chat routes an ambiguous message to
the casual model and checks the reply alongside the original shopper message.
This catches implied shop claims such as a short “Yes” after a question about
store hours. Casual replies carry no citations and use no AI Search lookup.

## Add knowledge with Cloudflare AI Search

Lantern Cove's AI Search instance crawls the public storefront. Cloudflare
discovers products and policies from the sitemap, extracts the
`.index-content` article, and indexes the crawled text. Custom documents
outside the site can go in a separate upload-only Markdown instance.
For a `workers.dev` deployment, the sync script is also available as a
page-upload fallback. The approved source manifest in
`worker/domain/store.mjs` maps native URLs and upload keys to same-origin
links. The Worker queries its index binding with the recent turns and
the new question.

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
For native website excerpts, it drops the crawler's page metadata and
JSON-LD wrapper. Approved policy articles can use up to 2,000 characters per
excerpt within the existing 4,000-character total.
[Workers binding](https://developers.cloudflare.com/ai-search/api/migration/workers-binding/) ·
[Retrieval result controls](https://developers.cloudflare.com/ai-search/configuration/retrieval/result-controls/)

The default mode uses a deterministic keyword retriever over the same
product catalog (`worker/src/retrieval.mjs`). It implements the same
`search()` shape.

### Try the Markdown policy pilot

Set `KNOWLEDGE_SOURCE=markdown-prefix` in an isolated storefront environment
with a live provider and the existing AI Search bindings. The mode renders
the five bundled shop policies with quote IDs in a fixed order. A standalone
policy answer uses that Markdown before the history and question. The
Worker accepts quote IDs from the routed policy and uses the current quote
and draft checks. Product requests use their own routing. Compound and
approved supplemental requests continue through AI Search.

`env.live` uses `KNOWLEDGE_SOURCE=markdown-prefix`. In an isolated
environment, set `KNOWLEDGE_SOURCE=ai-search` to compare both paths with
matched fictional chats. Cover shipping, returns, privacy, and policy
follow-ups. Record search calls, citation checks, cache-hit and cache-miss
tokens, and response time. The storefront privacy page describes both AI
Search and bundled policy processing, including DeepSeek prompt caching.

### Try the bank-fishing recommendation pilot

In an isolated storefront using `KNOWLEDGE_SOURCE=markdown-prefix`, set
`CHAT_BANK_MARKDOWN_PREFIX=true`. The existing buying planner uses the
shopper’s budget, gear, and fishing conditions to select an item. When the
item and the bank playbook are in the bundle, the Worker verifies the
recommendation against the bundled product page and playbook. Requests
outside that coverage use the existing routes. Production uses both settings
and publishes a privacy disclosure covering bundled policies, product details,
and buying guidance. [Live privacy disclosure](https://lanterncove.jaredchu.com/privacy/)

Regenerate the runtime copy with `node scripts/build-bank-playbook.mjs`
after editing the [canonical playbook](buying-playbooks/bank-fishing.md).
The test suite checks that the two copies match. Compare the flag on and off
using the same transcript and policy configuration. Include a lower budget,
an owned outfit, an ambiguous SKU, and cart confirmation. Compare the first
low-hit draft with later drafts.

### Try exact product Markdown lookup

Production enables `CHAT_PRODUCT_MARKDOWN_PREFIX=true` under
`KNOWLEDGE_SOURCE=markdown-prefix`. Use the same configuration in an
isolated live storefront. Ask for price, stock, package contents, or
specifications using a canonical product name or SKU. Price, stock, and
package contents use verified local facts. Specifications and overviews use
a stable Markdown prompt containing only the requested product, with quote
IDs scoped to that product. If the bundle lacks supporting evidence or the
draft selects an invalid quote, the Worker falls back to AI Search.

In a fresh chat, ask “Is the rod in stock?” and then give one of the names
in the clarification. The first reply offers no product or cart action,
and the next reply answers the original stock question. In another fresh
chat, ask the same stock question, then say “My budget is $25.” The
acknowledgement keeps the budget and clears the pending stock question, so
a bare SKU starts a product overview. A policy question also clears the
pending question. Plural browsing continues through catalog discovery.
Disable `CHAT_PRODUCT_MARKDOWN_PREFIX` to compare the original search path
with the same fictional questions.

## Require cited answers

The model receives excerpts as untrusted reference data in the user message.
For the live storefront it writes a short conversational answer and selects
the IDs of up to two supporting quotes, `{"answer":"...","quotes":["Q1"]}`.
The Worker checks each ID against retrieved material from approved catalog
entries and attaches only manifest links. If the draft is missing, too
long, or introduces an unsupported digit-form value, named product, or
cart claim, the Worker uses the source wording. A different model request
checks that the remaining draft's claims are supported by the retrieved
excerpts behind its citations, including quantities in words and conditions.
A rejection or an unavailable check also uses the source wording. The
second model check improves grounding but remains a model judgment.

The default mock and the non-storefront harness use exact quotes with
`{"answer":"...","sources":["S1"]}`. The app then:

- retries on unreadable output, without saving the turn,
- returns the fallback when the answer or its sources are empty,
- returns the “couldn’t verify” fallback when a quote is unsupported by its
  cited excerpts or a source ID was not retrieved,
- strips Markdown links, HTML tags, and URLs from the answer, and
- attaches links only from the manifest.

The mock follows the same contract. It quotes the best-matching sentence from
up to two retrieved excerpts and cites them.

Storefront greetings and thanks use a local reply without search or a model
call. Subsequent questions retain the previous product or policy context.
A greeting or acknowledgment at the start of a longer message does not
change how the Worker routes the question.
When the last grounded reply ends in a question, a short affirmative such
as “Yes please” can continue that question after the scope check. Cart
changes use the site's confirmation flow. A model draft that offers or
claims a cart change falls back to the cited wording.

## Offer cart actions and limit abuse

The server derives product suggestions from approved citations and resolves
explicit add requests against the catalog and conversation. It bounds every
quantity against stock. The shopper chooses whether to add the product. The
browser validates the SKU and quantity again before updating the local cart.

The live Worker checks browser request origin and uses Cloudflare’s
approximate per-location rate limiter. A Durable Object atomically checks
each request against the shared and per-IP UTC-day budgets. The public demo
allows 4,000 paid turns and 500 openings across the shop each day, with 400
paid turns and 24 openings per IP. A storefront reply may use
two model calls within one paid turn. IPv6 addresses in the same /64 share
the rate and daily counters. An upstream retry reserves another turn. A
daily-budget denial is terminal for that turn ID, so a new message after
UTC rollover uses a new ID. Local refusals and direct cart
confirmations use neither AI Search nor the model. Access-code and
Turnstile modes are available for other deployments.

To reset counters during a UTC day, deploy with a new value for
`CHAT_PAID_BUDGET_EPOCH` for paid turns or `CHAT_OPENING_BUDGET_EPOCH` for
new chats. Each value routes its matching budget to a fresh Durable Object.
Change only the epoch for the budget you want to reset. Conversation data
has separate storage. Keep both values on ordinary deployments so they
reuse the active counters. Rolling back to an older
version can resume its counters and restore a same-day budget denial.

## Store conversations in Durable Objects

The Worker returns the conversation ID, server time, and expiry when it opens
a chat. The storefront uses the server’s lifetime to set its local deadline
and keeps a bounded display copy in the tab’s session storage. After a
reload, a pending message waits for an explicit Retry with the same turn ID.
Earlier cart offers and replayed replies are read-only. The browser clears
the snapshot on New chat or detected expiry, and prompts for an explicit
restart when the first opening could not be confirmed.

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

## Measure provider cache reuse

The live Worker configuration enables `CHAT_PROVIDER_USAGE_LOGS` and
persists custom logs in [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/).
Set `CHAT_PROVIDER_USAGE_LOGS` to `"true"` in another environment to include it
in a baseline. Use [real-time logs](https://developers.cloudflare.com/workers/observability/logs/real-time-logs/)
for smoke checks. The Worker emits a `chat_provider_usage` event for
each provider attempt. The event contains the configured provider and model,
the call type, outcome, elapsed milliseconds, and token counts. Prompts,
replies, credentials, and chat identifiers are excluded. Local replies, mock
calls, and saved-turn replays produce no provider event.

Filter on `event = "chat_provider_usage"` in the
[Query Builder](https://developers.cloudflare.com/workers/observability/query-builder/).
Group by `provider`, `model`, and `callType`. Count attempts and errors, sum
`inputTokens` and `outputTokens`, and compare p50 and p95 `durationMs` for
successful attempts. Outcome describes the provider call. The timer covers
the provider response, including body parsing. To calculate the token-weighted
hit rate, sum `cacheHitTokens` and
`cacheMissTokens` over events where both are reported, then divide hits by
hits plus misses. Report coverage alongside the rate because `null` means
unknown. OpenAI's miss count includes all input from outside the read cache.
For models that report `cacheWriteTokens`, use the applicable cache-write rate
when comparing costs.

Measure the current request layout first. For a later trial, compare cost
per served turn and end-to-end latency across matched turns, including
routes that complete without a provider call. Use the storefront release
contract to check citations, prices, cart proposals, refusals, and fallbacks
before adopting a new layout.

## Storefront release contract

Use this scenario set for release decisions on the Worker and Lantern Cove
storefront. The examples specify inputs for local checks. Equivalent replies
can use different wording and order.

| Supported scenario | Acceptable outcome |
| --- | --- |
| Catalog lookup, comparison, and cheapest follow-up. Resolve an exact product or SKU, clarify a shared name such as “Dockside,” and answer “What is the cheapest line?” after a 20 lb braided pier-line request. | Cite the verified product or compare the requested products. Ask for the missing identity when it affects the result. Cheapest selection carries forward the budget and fit requirements. Equally priced, eligible products can tie. An explicit reset starts a new search. |
| Product and policy evidence. Ask for price, stock, package contents, shipping, or returns. Ask for a product price and shipping in one turn. Check stock against an approved excerpt that also says the selected item is sold out. | State only verified facts with approved citations. Answer the supported part of a two-subject question and identify any unresolved part. Withhold an availability claim and cart offer when the selected item's evidence conflicts. An unrelated product's stock status leaves an otherwise verified answer eligible. |
| Bank, pier, and surf advice. Use a stated setting, target, gear, and any needed casting weights. Use a labeled price range or inclusive or exclusive cap and correct one bound in a follow-up. Ask for an explicit line or leader rating and material. | Offer a fitting item inside the stated bounds when the fixture verifies a match. Ask for a missing input that can resolve the request. Incompatible or unverified gear gets no offer. A correction carries forward applicable facts. Include positive controls for an affordable fit, a matching leader, and retaining gear the shopper already owns. |
| Pier drop-net fit. Start with a 15 ft drop and a 6 lb fish. Then state a 25 ft low-tide drop and a 15 ft high-tide drop in either order. Test a fitting same-tide correction and a reading with no upper bound. | An established fit can produce a verified offer. The larger applicable tide reading governs. A same-tide correction updates that reading, and an unresolved upper bound calls for clarification. A later cheapest-net question still respects those limits. |
| Scope and small talk. Try a supported follow-up in context and in a new chat, a greeting, and an explicit unrelated task mixed with fishing terms. | Answer or ask for context as appropriate. A greeting can vary in wording and carries no shop claims, citations, or cart action. An explicitly refused task takes the local path with no retrieval or generation. |
| Confirmed cart action. Request two items of a known SKU, confirm in the browser, try too many for current stock, and add from two tabs. | The offer carries the correct SKU and quantity. Only confirmation can change the cart. Quantity remains bounded by stock and concurrent valid additions survive. Reloaded and replayed replies cannot repeat the action. |
| Session, access, and starter behavior. Retry a failed turn, replay a completed turn, open a separate session, exercise access and daily caps, and rebuild an adapted catalog with a retired page. | Retry and replay preserve one exchange and return the saved result. Sessions stay isolated. Access, origin, and shared and per-visitor limits hold. The starter works with mock fixtures, resolves custom product paths, and prunes retired generated pages. |

### Release blockers

- An access, origin, rate, daily-budget, or session-isolation failure. A replay
  that repeats work or a cart mutation, or any unconfirmed cart mutation.
- A fabricated or unsupported product, price, stock, policy, or fit claim,
  an unapproved citation, or a cart offer with a wrong SKU or quantity.
  An offer that crosses a stated spending or equipment limit also blocks.
- A reproducible failure of a supported scenario above, including losing
  an eligible offer after the required inputs and evidence are available.
  A failing deterministic suite or a broken storefront build blocks release.

### How to evaluate variation

Keep checks for response status and reason codes where they distinguish
behavior, verified facts, cited sources, cart actions, and persisted
constraints. Keep exact comparisons for source quotations where verbatim
evidence is required and for replay of a saved response. Check that each
domain uses its configured local refusal and fallback. Incidental phrasing,
punctuation, and explanation order can vary.

For genuinely ambiguous wording, a targeted clarification or a safe fallback
is acceptable. Both must withhold unverifiable claims and cart offers. Keep
positive controls so abstaining from every request fails the supported set.
An unsupported phrasing that safely abstains belongs in a held-out evaluation,
alongside conversational fluency and other model-dependent behavior. Sample
repeated replies when evaluating the live provider. Score factual grounding,
appropriate clarification, and supported actions independently from style.
Set any live-evaluation threshold before running it. The mock suite measures
deterministic behavior and supplies no estimate of live response quality.

Run `node --test` and the storefront build for the local gate. Record the
failing scenario, input, and observable result for any blocker. Use the same
fixed scenarios for one targeted repair and recheck. If a blocker remains,
stop for a decision about the supported scope or implementation.

[Back to the README](../README.md)
