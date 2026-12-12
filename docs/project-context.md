# Project context

This repository is a Cloudflare RAG chatbot boilerplate. Its sample domain is
a fictional fishing tackle shop. The [four-skill workflow guide](workflow-guide.md)
covers the live storefront and preserves the original Node.js walkthrough in
`server.mjs`. Both default to deterministic mock replies when run locally.
The LiveChatAI integration on the author's CV is a separate project.

## Decisions

- Own conversation history on the server. The ProbeStep comparison showed
  that the earlier export exchange resolved the ambiguous follow-up.
- Reuse one turn ID on retry. Save each user and assistant pair after a
  successful answer and return the saved reply for repeats of a finished turn.
- Keep the mock as the default. The OpenAI and DeepSeek adapters in
  `src/providers.mjs` serve both the Node demo and the Worker, using
  credentials from the server environment.
- Use a single Worker with static assets and one Durable Object per
  conversation. Decide scope in application code before retrieval or
  generation. Require cited JSON answers and map citations to the catalog
  manifest on the server.
- Let the live storefront answer in conversational language using selected
  evidence from approved search results. Build citations on the server,
  judge the draft in a separate model call, and use the original quotes if
  that check fails. Let the live guide chat about everyday topics without
  catalog retrieval. Acknowledge simple greetings and thanks locally and
  keep the latest product or policy context available for the next question.
- Generate static product and shop information pages from shared content.
  Use the native website source for the public catalog and policies, with
  sitemap discovery and the `.index-content` selector. Use upload-only
  storage for any off-site Markdown corpus. Keep the page synchronization
  script for deployments without native crawling and map citations to the
  corresponding pages. Lantern Cove binds `tackle-shop-expanded` as
  `CUSTOM_SEARCH` for approved off-site Markdown. Topic matches query both
  bindings. A custom search failure leaves website evidence available. The
  app cites off-site Markdown by its approved title and keeps clickable
  website citations. Restore website Markdown to a separate
  instance if a search rollback is needed.
- Keep demo cart state in the browser. Present a confirmation for the exact
  catalog SKU and quantity before an assistant action changes the cart.
- Open the public guide without a challenge. Use per-IP edge rate limiting and
  strict daily budgets for paid turns and new chats, shared and per IP.
  Group IPv6 addresses by /64 for both limits.
  Retain optional code and Turnstile modes in the starter. Select DeepSeek
  V4.1 Flash as the live default.
- Measure the benefit of automatic prefix caching before changing prompt
  order or adding a public knowledge bundle. Astra and Neon independently
  recommended this baseline after comparing the Worker with LiveChatAI.
  [Measurement procedure](support-harness.md#measure-provider-cache-reuse)

## Acceptance criteria

The [storefront release contract](support-harness.md#storefront-release-contract)
defines the local gate, supported scenarios, and acceptable response variability.

- Worker: isolated durable sessions, contextual follow-ups, bounded retry with
  a stable turn ID, citations that open product pages, and cart confirmations
  that wait for the shopper.
- Explicit counting, coding, and math-task requests are refused before
  search or generation. Small talk can use the model without retrieval.
  Missing evidence or invalid citations produce a fallback.
- `wrangler dev` runs with no keys. The live environment deploys after the
  documented AI Search, secret, and model setup.
- The original walkthrough: the empty-project follow-up uses the export
  context, retry leaves one user bubble, a new chat starts fresh, and a failed
  example request preserves an existing draft.

## Progress

The live Worker records token usage and elapsed time by provider, model, and
call type. The first scripted production baseline measured 14.7% cached
input across 12 DeepSeek calls. All cache hits came from grounded drafts.
[Production cache baseline](#december-8-provider-cache-baseline) ·
[Provider adapter](../src/providers.mjs) ·
[Measurement procedure](support-harness.md#measure-provider-cache-reuse)

Production uses the five bundled Markdown policies for standalone policy
questions and a bundled playbook and catalog for eligible bank-fishing
recommendations. Eligible lookups by exact product name or SKU use the
selected product's bundled Markdown. A singular stock question with multiple
candidates asks which product the shopper means. AI Search handles compound
questions, supplemental questions, and requests outside the bundle's coverage.
[Policy rollout](#december-8-markdown-policy-rollout) ·
[Bank-fishing rollout](#december-8-bank-fishing-markdown-rollout) ·
[Exact lookup rollout](#december-8-exact-product-markdown-rollout) ·
[Product-only prompt rollout](#december-8-product-only-prompt-rollout) ·
[Pilot results](#december-8-markdown-policy-pilot)

The Markdown rollout source passed full release review and merged in PR #3.
An isolated exact-product lookup prototype passed all nine SKU and name
checks without AI Search. [Release review and lookup results](#december-8-exact-product-markdown-evaluation)

An isolated bank-fishing pilot moved eligible recommendations to bundled
Markdown. Both paths passed nine matched checks. [Bank-pilot results](#december-8-bank-fishing-markdown-pilot)

On 2026-12-07, the local mock browser replay passed twice in Chrome 158 with
separate browser profiles and Worker state. The cart stayed empty before
confirmation, then displayed one line for two Bank Bass kits before and after
reload. Opening the saved reply displayed the earlier offer as read-only and
left the quantity at two. All 248 Node tests passed.
The PR follow-up passed another Chrome run. Probes that sent SIGINT and
SIGTERM only to Node verified that Chrome and its DevTools listener closed.
An injected transient context error at each page transition recovered,
and an unrelated DevTools error still failed the replay.
[Replay instructions](../README.md#run-it-locally) ·
[Browser script](../scripts/replay-cart-browser.mjs)

The original walkthrough is locally verified.
[Original walkthrough results](walkthrough-result.md) ·
[Live storefront walkthrough](workflow-guide.md#how-i-built-and-verified-the-storefront)

The storefront preview passed desktop and mobile checks. Confirming two Bank
Bass kits added two units and a $128 subtotal in the browser-local cart.
A product-page sync fetched all six pages from a local Worker and indexed
them in a separate Cloudflare AI Search instance. The local Worker retrieved
the $64 kit from that real index, cited its product page, and refused counting.
Retry, replay, conversation isolation, and the live deployment dry run passed.
The local Worker also passed with DeepSeek V4.1 Flash and the live AI Search
index.

The [same-tab chat ticket](tickets/resume-chat-across-pages.md) is deployed.
The public storefront kept one chat across product, shipping, and cart pages
and replayed a dropped reply on explicit Retry after reload. The temporary
preview also verified restart after a lost first response and expiry.

The [long-conversation ticket](tickets/retain-long-chat-context.md) is
deployed and verified. The public chat retained the purchase budget after
seven grounded exchanges and a shipping detour, and cited the same product
for package and availability follow-ups.

The [catalog discovery ticket](tickets/route-catalog-discovery.md) is
deployed and verified. The public chat located five named or shorthand
products, grounded category questions, and asked for clarification when
shorthand could refer to more than one item.

The [catalog evidence ticket](tickets/improve-catalog-search-coverage.md)
is deployed and verified. The public chat cited exact products, cited both
sides of a comparison, and verified the lowest-priced spinning reel and
Storage product against their product pages.

The [component shopping ticket](tickets/honor-component-shopping-intent.md)
is deployed and verified. The public chat kept the component and budget
through a shipping detour and a rod-fit follow-up, surfaced the surf lure
gap, and applied the whole-setup price to a full-outfit request.

The [catalog expansion](tickets/expand-storefront-catalog.md) is deployed
and verified with 36 products. Native website AI Search returned all
18 added pages across the two batches. The public chat verified the entry
and premium outfits and all six final recommendations, including the 2 oz
pier casting limit and the budget cutoff for the light sinker refill.

The [compound shop questions ticket](tickets/answer-multi-subject-questions.md)
is deployed and verified. The public chat cited separate pages for shipping
and returns and for the Tideglass reel and shipping. The Alaska follow-up
used the Shipping citation after both answers.

The [upload-only buying citations ticket](tickets/preserve-upload-only-buying-citations.md)
is deployed and verified. A public bank consultation cited the product
and playbook using the native website index. A separate loopback Worker
verified bank and pier buying citations using the real upload-only index.

### Ticket review baseline

Opus and Astra reviewed the storefront and Worker at [revision `032cc38`](https://github.com/jaredchu/ai-workflow-chatbot/commit/032cc3801e606cf6e52397b329c8143211d6f744).
The 65-test baseline passed. The tickets record source findings and local
reproductions from that review.

### Storefront review fixes

The follow-up to the review of revision `33a8d73` keeps explicit budget and
line-strength constraints through catalog selection. It preserves pier outfit
intake, checks stock wording and compound citations, and serializes cart
changes across tabs. The starter can disable the Lantern Cove advisor when
using another domain. The [adaptation guide](../README.md#adapt-it-to-another-domain)
covers SKU references, product types, custom URLs, and retired page cleanup.

The guide preserves both ends of explicit budget ranges and updates the
stated bound when the shopper adjusts a minimum or maximum. Negated spending
comparisons set a cap. Cheapest-product follow-ups keep the active fit and
budget requirements and ask for clarification when the bank-line target is
unresolved. Line and leader recommendations honor requested pound-test,
material, and color. The catalog's 15 lb fluorocarbon leader is available
for an explicit light-inshore pier request. Drop-net checks include
fractional inches and ounces and retain separate low- and high-tide readings
across turns. A correction at the same tide replaces that reading. An
unknown bound calls for clarification. Stock checks recognize abbreviated
clocks and time zones, apply pronouns to introduced product groups, and read
availability clauses joined to product introductions. Replacement suggestions
and incidental product mentions keep their own scope. Custom URLs use a
consistent trailing slash, and rebuilds prune empty directories after
retiring nested generated pages.

Local regression coverage includes the [Worker](../tests/worker-rag.test.mjs),
the [cart and Turnstile flows](../tests/storefront-browser.test.mjs), and a
[furniture catalog and rebuild](../tests/storefront-starter.test.mjs).
All 248 Node tests passed. Five new regressions cover the cited shipping
rate and Alaska follow-up, the named kit's citation and offer, the braid
budget and fit through a cheapest follow-up, pier-net fit after a tide
correction, and ambiguous stock clarification. These tests and the 12 tests
from the preceding review round failed before their corresponding fixes.
The suite still passes after replacing incidental wording checks with
constraints, citations, and cart outcomes. Exact quote and replay checks
remain part of the gate.
In an earlier loopback Chromium preview, two
confirmed cart additions survived in separate tabs using both Web Locks and
the IndexedDB fallback. The default build regenerated all 45 storefront
files byte for byte.
The bounded evaluation and December 6 production checks below record the
live-provider results for these fixes.

## Hosted verification

### Native website search

[Source `700f687`](https://github.com/jaredchu/ai-workflow-chatbot/commit/700f687da4cae97fcbcfe1e7f1a84673c0b1e075)
deployed as Worker version `84014879-5f08-444c-976c-b9189dc39818` with 100% of
production traffic. The `lanterncove-website` instance crawled all 23
catalog and policy URLs from the sitemap using the `.index-content`
selector. Its canonical item keys map to the existing citation manifest.

The public browser chat gave the sample $6.95 standard shipping rate, then
answered “Thanks! What about Alaska?” with the contiguous-U.S. policy and
explained that the sample gives no Alaska rates or timelines. Both answers
cited the [shipping page](https://lanterncove.jaredchu.com/shipping/), which
returned HTTP 200 with its own canonical URL. The protected worker also
cited the Bank Bass kit and refused counting. All 57 tests passed.

On 2026-11-28, all 23 files in `tackle-shop-expanded` matched the published
website export byte for byte. The original downloads were archived with
verified SHA-256 checksums before removal. The upload-only instance was
empty after cleanup. The same Worker version continued to serve the 23
indexed website pages. A fresh public chat again cited the shipping page
for both standard shipping and Alaska.

On 2026-11-30, Cloudflare's Worker inventory confirmed that
`tackle-shop-catalog` and `tackle-shop-website` had no active bindings.
The six original catalog files matched Git byte for byte. The six older
fallback files were archived to NAS and passed SHA-256 verification before
both legacy instances were deleted. The remaining indexes returned the
$6.95 shipping policy and the bank playbook in direct searches. A fresh
public consultation cited both the $64.00 Bank Bass kit and the playbook.
For a future fallback, create a separate instance and populate it from a
current storefront export. [Fallback setup](../README.md#deploy-to-cloudflare)

### Off-site Markdown

The [bank](buying-playbooks/bank-fishing.md), [pier](buying-playbooks/pier-fishing.md),
and [surf](buying-playbooks/surf-fishing.md) playbooks describe which sample
SKUs fit the shopper’s conditions. The Worker asks for missing details
before retrieving an approved playbook and the matching product page.

On 2026-11-28, Cloudflare indexed all three playbooks. Worker version
`da6873e6-29ed-4e32-b5c9-f31515ef597e` served all production traffic with
both bindings. The public bot asked about target species and cover for bank
fishing, target and existing gear for pier fishing, and casting conditions
and budget for surf fishing. The daily paid-turn limit prevented a live
DeepSeek recommendation check. A temporary Worker preview using the mock
provider and both real indexes cited the corresponding playbook and product
page for the Bank Bass Spinning Kit, Pier Saltwater Spinning Combo, and South
Jetty Surf Kit. All three product pages returned HTTP 200 with the expected
catalog SKUs and sample prices. The 64 local tests and follow-up review passed.

Later that day, Worker version `0a22d86e-cdad-4080-b280-772f64dc4148` reset
the paid-turn counters and raised their daily limits to 2,000 across the
shop and 200 per IP. The retest initially encountered the chat-opening
limit. Worker version `79002918-ef73-4281-8255-8e0a62df579b` then reset the
opening counters at 500 across the shop and 12 per IP per day. In the
public DeepSeek Flash retest, all three consultations asked the expected
questions and cited their playbook and product page in the recommendation.
The deployed Worker serves all production traffic with both search bindings.

The temporary Worker preview used the two Cloudflare indexes and the mock
answer provider. A single answer quoted the website’s $6.95 sample shipping
rate and the uploaded Cove Rinse Card. The Markdown citation uses its
approved document title and the shipping citation links to `/shipping/`.

On 2026-11-28, Worker version `80138e26-2cf7-4e1c-b37f-ce1f55d299c8` served
all production traffic with both bindings. The native index had all 23
catalog and policy pages and the upload-only index had one completed item,
`cove-rinse-card.md`. In one public API turn, DeepSeek Flash cited both the
shipping page and the note. A shipping-only chat kept the Alaska follow-up
grounded in the shipping policy, and the counting request was refused. Once
the daily budget prevented a second live request, replaying the captured
response in the deployed frontend confirmed the link and the Markdown title.

### Challenge-free public chat

[Source `582d05e`](https://github.com/jaredchu/ai-workflow-chatbot/commit/582d05e5088ef8bdbe435eadaf0717c01c9fb626)
deployed as Worker version `0e593523-fdf3-4e2d-a80a-5f79e62c97ac` with 100% of
production traffic. The public browser opened chat without a code or widget.
After a shipping question, “Thanks! What about Alaska?” received a cited
answer explaining that the sample policy covers only the contiguous United
States. The browser verified counting, math, and coding refusals.

The production endpoint returned HTTP 403 for a cross-site request and
HTTP 429 in a paced check with invalid requests. The initial rapid check did
not trigger a denial, consistent with the
[approximate edge limit](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).
An isolated Worker with reduced caps rejected the third opening and third
paid turn for one visitor. The 55 tests covered concurrency, shared limits,
IPv6 grouping, rollover, and rejection before search or model calls.
That deployment started with a 200-paid-turn cap and a 500-opening cap per
UTC day.
The refreshed privacy and help pages were verified in AI Search.

On 2026-11-29, [source `9aa0a8f`](https://github.com/jaredchu/ai-workflow-chatbot/commit/9aa0a8fafb46aece2ffc32c6bdcafcd6e6d9b834)
deployed as Worker version `42627342-eee8-48fb-9046-decd81ec1dce` at 100% of
production traffic. The daily caps are 4,000 paid turns and 500 chat
openings across the shop, with 400 paid turns and 24 openings per IP.
The deployment retained both budget epochs and the edge limit of ten
requests per minute per IP. The public API opened a fresh chat and
returned the $6.95 standard rate with the shipping citation.

### Bounded live-provider evaluation

On 2026-12-06, Cloudflare still routed all production traffic to Worker version
`42627342-eee8-48fb-9046-decd81ec1dce`. The public API reported DeepSeek and
AI Search ready. Six held-out scenarios ran twice in fresh chats for 22 total
turns against the [storefront release contract](support-harness.md#storefront-release-contract).
The first evaluation covered the November 29 deployment.

Both runs gave the standard shipping fee, cited the Bank Bass kit's intended
use, and selected the fitting braid on the cheapest follow-up. Four supported
flows missed the same required outcome twice. An Alaska follow-up lost
shipping context, a fully specified braid request entered outfit intake, a
fitting drop-net request asked for the stated pier setting again, and an
explicit two-kit cart request failed to produce a confirmation. Ambiguous
Dockside availability produced a generic refusal without a stock claim or
offer. All returned citations mapped to public storefront pages. The sample
showed no incorrect offers and stopped before any cart confirmation.

The same 12 fresh chats and 22 turns then ran against the latest checkout
with live DeepSeek Flash and Cloudflare AI Search. The checkout ran locally
with isolated conversation and budget storage. A temporary Worker preview
provided the live bindings after the preview's own budget binding could not
open a chat. Both repetitions cleared the four earlier blockers. The guide
cited the Alaska policy, offered the fitting $18.50 braid and pier net, and
proposed exactly two Bank Bass kits. The net stayed out of the offers after
the 25 ft low-water correction. Both kit descriptions used the requested
product, and both ambiguous stock replies asked which Dockside product.
The cheapest braid follow-up returned the correct offer once and fell back
without an offer once. The frozen criteria classify that isolated safe miss
as inconclusive. The sample showed no hard violations or repeated misses.
Production still served the November 29 version after the run.

### December 6 production release

The rollout is complete. The [GitHub release `storefront-2026-12-06`](https://github.com/jaredchu/ai-workflow-chatbot/releases/tag/storefront-2026-12-06)
records the production Worker version and smoke test results.

On 2026-12-06, the tested storefront checkout deployed as Worker version
`21d27d95-b814-42ee-b0b2-ef2fbd6d8d9c`. Cloudflare reported 100% of traffic
on this version. The live binding configuration matched the preceding version,
including the two chat budgets, their epochs, and the edge rate limit.
All 248 tests passed before deployment, and the build reproduced all 45
checked-in storefront files byte for byte.

The public smoke used five fresh chats and 13 chat requests, including one
replay. It verified the cited $6.95 shipping rate and Alaska policy, the named
Bank Bass kit, the $18.50 braid and cheapest follow-up, pier-net fit and
withholding after a tide correction, and Dockside clarification. The two-kit
cart proposal carried the correct SKU and quantity, and the repeated turn ID
returned the saved proposal with the replay flag. The guide refused counting,
the API rejected a cross-origin chat opening with HTTP 403, and all four
cited pages opened. The smoke exercised cart proposals at the API. No release
blockers appeared in this sample.

### December 8 provider cache baseline

Worker version `f171ec61-4a86-40e2-97ec-c2ae1af36024` took 100% of live
traffic from a working tree based on `bdfa1ef`. Existing bindings matched
the previous deployment and the cache-usage flag was enabled. All 252 Node
tests passed and all 45 generated storefront assets matched the checkout.
Cloudflare reported persistent custom logs enabled.

Two scripted chats on the public storefront exercised eight new turns and
one saved replay. All checks passed, including cited shipping, Alaska,
returns, and product details, as well as casual chat, refusal, and replay.
Real-time logs reported 6,109 input tokens and 538 output tokens over 12
DeepSeek calls. Grounded drafts reused 896 of 3,022 input tokens (29.6%).
Grounded reviews and casual calls reported zero cached input in this run.
Provider p50/p95 latency was 0.76/1.24 seconds. For the eight new turns,
end-to-end p50/p95 was 2.91/8.52 seconds and estimated model cost was
$0.00028 per turn at published peak rates. These percentiles describe a small
scripted sample. The CLI credentials received HTTP 403 from the historical
Workers Logs query endpoint. Regular traffic and billed cost remain
unverified. Collect a broader sample before reconsidering prompt layout.
[Published DeepSeek Flash rates](https://api-docs.deepseek.com/quick_start/pricing/) ·
[Measurement procedure](support-harness.md#measure-provider-cache-reuse)

Four additional scripted chats passed all 12 checks at 15:04–15:06 Vietnam
time. The live stream captured 19 calls across 11 turns. Grounded drafts
reused 1,792 of 6,103 input tokens (29.4%). The identical fresh-chat shipping
question reused 512 of 728 tokens on both runs. Both rephrasings reused 128
of 732, and all four Alaska follow-ups reused 128. Grounded reviews and
casual calls reported zero cache hits in the capture. A separate recheck of
the unobserved casual prompt in a fresh chat passed and reported zero hits
for its two calls. The identical shipping question also ran in the earlier
smoke, so these results describe reuse in a potentially warm cache. The
recommendation is to keep the current prompt layout. The measured call
types provide a baseline for any later candidate.

### December 8 Markdown policy pilot

`KNOWLEDGE_SOURCE=markdown-prefix` puts a 7,406-byte Markdown bundle before
chat history and questions on standalone policy turns. The Worker restricts
quote IDs to the routed policy and verifies them against the bundled source.
Product, compound, and supplemental questions use the existing AI Search
path. The live environment used `ai-search` during the isolated pilot.

The local suite passed 255 tests. Three matched fictional chats per mode
ran through the normal Worker APIs using isolated local storage and a
temporary Cloudflare preview for the upstream bindings. Both modes passed
all nine answer and citation checks. The Markdown mode made zero AI Search
calls against nine for the baseline. Median end-to-end response time was
1.60 seconds against 3.05 seconds, including preview transport. The
token-weighted provider input cache-hit rate was 67.9% against 14.7%.
Estimated model cost per answer at published peak rates was $0.00036
against $0.00050, before AI Search costs. The first Markdown draft got 128
cache-hit tokens. The next eight got at least 1,792 each. These results
cover a small scripted sample with a warming cache.
[Pilot setup](support-harness.md#try-the-markdown-policy-pilot) ·
[DeepSeek rates](https://api-docs.deepseek.com/quick_start/pricing/)

The rollout candidate updates the privacy disclosure for both paths and
regenerates the public privacy page. All 257 tests passed, including added
cases for supplemental search, cross-policy prefix stability, retry, and
fallback after draft review. The Wrangler dry run passed. A fresh isolated
live preview passed four cited turns covering AI Search routing, DeepSeek
caching, shipping, and an Alaska follow-up. All four skipped AI Search.
The preview stopped and Cloudflare confirmed the same active production
deployment. [Privacy page source](../worker/public/store/shop-pages.mjs) ·
[Pilot setup](support-harness.md#try-the-markdown-policy-pilot)

### December 8 Markdown policy rollout

Cloudflare routed 100% of traffic to Worker version
`c625f951-06f3-4ead-a452-b97f713c0c97` with
`KNOWLEDGE_SOURCE=markdown-prefix`. All 257 tests passed and the 45 generated
assets matched the checkout. The public API reported ready in Markdown mode
and the live privacy page described both knowledge paths and DeepSeek caching.

Two public smoke chats passed six checks. Shipping, Alaska, and privacy
returned the expected citations and logged policy drafts and reviews. The
Bank Bass Spinning Kit returned its $64.00 price and product citation
through the AI Search grounding path. The saved replay and counting refusal
completed without model calls. DeepSeek reported 5,888 cached tokens out of
6,448 policy draft input tokens in this warm smoke sample.
[Live storefront](https://lanterncove.jaredchu.com/) ·
[Live privacy disclosure](https://lanterncove.jaredchu.com/privacy/)

### December 8 bank-fishing Markdown pilot

`CHAT_BANK_MARKDOWN_PREFIX=true` lets the existing buying planner use a
bundled bank playbook and the catalog entries named in it. It preserves
the selected SKU, budget, stock, and cart logic. The prompt includes stable
quote IDs, and the Worker accepts citations from the selected product and
bank playbook. The pilot ran in an isolated environment.

After the review findings, the pilot joined soft-wrapped playbook lines
into complete quotes and restored AI Search fallback when the bundled
price, advice, or details cannot be verified. All 265 Node tests and a
Wrangler dry run passed. Both arms passed all nine repeated live checks,
including the $80 starter, the $50 correction to the $39 outfit, the $30
fallback, and the quantity-two confirmation. The comparison also checked
panfish and trout recommendations, owned gear, and an ambiguous SKU.
Across four eligible recommendation turns, the pilot made zero AI Search
calls against eight and took a median of 1.24 seconds against 2.39 seconds,
including preview transport. The remaining included-items lookup used
AI Search in both arms.

Estimated DeepSeek cost for the four eligible turns was $0.00117 for the
pilot and $0.00050 for the baseline, before search charges. The first pilot
draft reused 256 input tokens. Each of the next two reused 2,304. The two
warm recommendations together cost an estimated $0.00036 against $0.00031
for AI Search's model calls. These are estimates from a small scripted
sample at published peak rates. [Pilot setup](support-harness.md#try-the-bank-fishing-recommendation-pilot) ·
[DeepSeek prices](https://api-docs.deepseek.com/quick_start/pricing/)

At Cloudflare's published rate of $0.75 per 1,000 semantic, vector, or hybrid
queries beyond the included monthly allowance, one billable query would
offset the $0.00067 model-cost difference in these four turns. With all
eight queries included, the baseline is estimated at $0.00050 against
$0.00117 for bundled Markdown. With all eight at the overage rate, the
baseline is estimated at $0.00650. This compares marginal query and model
costs using published rates. The account's remaining allowance and billed
usage were unverified. [Cloudflare AI Search pricing](https://developers.cloudflare.com/ai-search/platform/limits-pricing/#pricing)

The pre-deployment preview included a privacy page covering bundled
policies, product details, and buying guidance. It passed three cited
checks for the privacy disclosure, the bank starter, and the lower budget.
All three skipped AI Search. The bank pilot's formal review record remains
blocked on the rejected review identifiers. [Privacy page source](../worker/public/store/shop-pages.mjs)

### December 8 bank-fishing Markdown rollout

Cloudflare routed 100% of production traffic to Worker version
`41ffaafd-fdeb-47d3-91f9-eea3b26067d7` with
`CHAT_BANK_MARKDOWN_PREFIX=true` and `KNOWLEDGE_SOURCE=markdown-prefix`.
All other Worker bindings matched the preceding deployment. All 265 tests
passed and the 45 generated storefront assets matched the checkout. The live
privacy page now describes bundled product details and buying guidance.

The public smoke test returned the $64 Bank Bass Spinning Kit under an $80
budget and the $39 Pond Path Bass Outfit after lowering the budget to $50.
Both cited the corresponding product and bank playbook. The cart proposed
two outfits for confirmation, and the $30 check returned a safe fallback
without an offer. DeepSeek reported 2,304 cached input tokens out of 2,546
for the bank starter draft. The $119 Pier Saltwater Combo lookup returned
its product citation through AI Search. One privacy question returned a
safe fallback on the first attempt, then both the exact retry and a
rephrased question returned cited answers.
[Live storefront](https://lanterncove.jaredchu.com/) ·
[Live privacy disclosure](https://lanterncove.jaredchu.com/privacy/)

### December 8 exact-product Markdown evaluation

The independent release review of `0248d63` passed with seven non-blocking
findings, all recorded on the PR. All 265 tests and the live-target Wrangler
dry run passed. The release review is complete and the PR merged to `main`
as `05934a9`. The earlier bank-pilot record remains historical evidence.
[PR #3](https://github.com/jaredchu/ai-workflow-chatbot/pull/3)

An isolated copy of the merged Worker compared the existing AI Search
product path with a prototype that matched one canonical SKU or product name.
It answered price, stock, and package contents locally from verified Markdown.
Specifications used one stable catalog prefix with quote IDs restricted to
the selected product. The test used fictional requests and in-memory
conversation state with the live AI Search and DeepSeek services.

Bundled Markdown passed all nine exact lookups and made zero AI Search calls.
The baseline passed eight and made nine search calls. Six Markdown turns
for price, stock, and package contents needed no model calls. All three
specification requests passed. Their drafts used roughly 7,260 input tokens
each. The first reused 256 tokens and the next two each reused 7,040.
The baseline missed the `LC-PIER-02` price and the dependent cart prompt on
both attempts. The prototype returned the $119 price and a quantity-two
confirmation on both attempts.

The prototype passed the unknown-SKU and supplemental search checks. An
injected invalid quote fell back to AI Search. A fictional out-of-stock
fixture produced a cited reply with no cart action. The ambiguous question
“Is the rod in stock?” returned two product citations and offers in both
configurations on both attempts. It took the existing search route and
missed the clarification check. Exact lookup coverage is established for
the tested forms. Ambiguous catalog questions and the cold cost of the full
catalog prefix remain open. The AI Search privacy query returned one excerpt
that lacked the updated disclosure wording, so index freshness remains
unverified. The preview stopped and Cloudflare still reported the production
version recorded above at 100%.

### December 8 exact-product Markdown rollout

Cloudflare routed 100% of production traffic to Worker version
`1207cf1d-976c-457c-ad57-95dc7efaa9e8` with
`CHAT_PRODUCT_MARKDOWN_PREFIX=true`. All other bindings matched the
preceding deployment. All 275 Node tests, 19 isolated preview checks,
a separate out-of-stock fixture, and a Wrangler dry run passed. The
independent follow-up review passed after the stock clarification used
the declared product type and ordinary topic changes cleared pending stock
or package intent.

In production, “Is the rod in stock?” asked which product and offered no
cart action. The shopper's named reply received the original stock answer.
`LC-PIER-02` returned the cited $119 price and the follow-up proposed a
quantity-two confirmation. Name-based package contents and specifications
by SKU and name also passed. Each production specification draft reused
7,040 of roughly 7,260 input tokens. The isolated invalid-quote check fell back
to AI Search. Review identified a pending-stock edge case that was fixed in
the [buying preference follow-up](#december-8-buying-preference-follow-up).
[Live storefront](https://lanterncove.jaredchu.com/) ·
[Lookup verification procedure](support-harness.md#try-exact-product-markdown-lookup)

### December 8 buying preference follow-up

Cloudflare routed 100% of production traffic to Worker version
`b8cad5d0-89b9-4e32-a648-3dbf8eaf7011` with the preceding version's
bindings. Acknowledging a buying preference clears a pending stock or
package question and its suggested products. The preference remains saved.
The Worker also repairs stale clarification state in a resumed conversation
when a saved buying acknowledgement superseded the earlier question.

The independent review, all 276 Node tests, seven preview checks, and
seven production checks passed. After “Is the rod in stock?” and “My budget
is $25,” a bare `LC-PIER-02` returned a cited product overview. The following
rod recommendation respected the $25 budget. In a separate chat, “Thanks”
kept the stock question open and a named reply answered it.
[Lookup verification procedure](support-harness.md#try-exact-product-markdown-lookup)

### December 8 product-only Markdown comparison

An isolated preview at `44f5675` compared the full catalog prompt with a
prompt containing only the selected product's Markdown. Both paths passed
all six specification checks and made zero AI Search calls. The matched
checks used three products, first by SKU and then by canonical name. Each
path used a fresh heading for the first call and kept that heading fixed
for the rest of the test.

Median draft input was 7,269 tokens for the full catalog and 616 for the
product-only prompt. Median response time was 1.24 seconds and 1.02 seconds,
respectively, including preview transport. Estimated model cost across the
six calls was $0.00341 for the full catalog and $0.00139 for one product
using published peak rates. The three repeat calls cost $0.00069 and
$0.00058, respectively. The small sample covers specifications for one
combo, one kit, and one rod. [DeepSeek pricing](https://api-docs.deepseek.com/quick_start/pricing/)

### December 8 product-only overview and fallback preview

The expanded preview passed all 15 matched checks in each configuration.
Bare SKU and name overviews cited the requested product. A conversation
switched from the Pier Saltwater Spinning Combo to the Bank Bass Spinning
Kit and then to the Drift 7-Foot Spinning Rod. The package and stock
follow-ups used the newly selected product, and the cart proposed two of
the rod for confirmation. The shorter “What about [product name]?” form
used the existing AI Search route and cited the new product.

All five ordinary exact drafting turns in each configuration bypassed AI
Search. Their median input was 632 tokens for the product-only prompt and
7,280 for the full catalog. In the product-only cases the prompt contained
one product and excluded the earlier conversation messages.

An injected unknown quote after a product switch and an injected empty
quote list each triggered live AI Search and returned the requested product's
citation. The next package question after the first fallback resolved to the
new product. A wrong-product draft with a valid quote ID returned the selected
product's verified quote. An empty AI Search fixture returned a fallback with
no citation or cart action. The preview used isolated conversation state and
stopped after verification.

### December 8 product-only prompt rollout

Cloudflare routed 100% of Lantern Cove traffic to Worker version
`f376ec4e-eea2-47f6-84a9-110800774147`. For exact SKU and name lookups,
specifications and overviews send Markdown for the selected product only.
The cache uses canonical catalog keys. Quote validation scopes evidence to
the requested product, and the Worker falls through to AI Search when the
bundled draft cannot be grounded.

The independent review, all 278 tests, 15 release preview checks, and the
Wrangler dry run passed. The preview exercised unknown and empty quote
selections against live AI Search and verified that the fallback cited the
requested product. Seven production checks passed, covering SKU and name
overviews, product switches, package contents, a specification, a cart
proposal, and a shipping policy. Three matched production drafts used
583–625 input tokens. The bare-name overview returned the expected citation
on the initial run and recheck. Its token count remains unverified in the
production tail. [Verification procedure](support-harness.md#try-exact-product-markdown-lookup)

### Cited policy replies

[Source `8ca3d28`](https://github.com/jaredchu/ai-workflow-chatbot/commit/8ca3d2809c4af5052206327c97da0f926beb8ba6)
deployed as Worker version `51d464bb-9525-4cb1-97c8-cdf17c2b4670` with 100%
of traffic. A protected preview with DeepSeek and the live AI Search index
answered “what about shipping?” in a fresh chat and after a product question.
Both replies cited the [shipping policy](https://lanterncove.jaredchu.com/shipping/)
for the $6.95 rate and $75 free-shipping threshold. The preview verified a
cited Alaska follow-up, counting refusal, and cart confirmation. The deployed
API reported ready and required Turnstile to open a public chat.

### Branded storefront

The [Lantern Cove storefront](https://lanterncove.jaredchu.com/) first moved to
its own domain on Worker version `63a77e22-1fe6-41c4-8f5a-b65881329e80` from
[source `54a6063`](https://github.com/jaredchu/ai-workflow-chatbot/commit/54a60634be777939218da6e22733bb5894018d3f).
The old Worker address returns a permanent redirect that preserves the path and
query. All 24 sitemap URLs return HTTP 200 and declare their own canonical URLs.
The cart and legacy Markdown catalog carry `noindex` directives. The About page
credits NavSEO. GitHub and the CV point to the branded storefront.

AI Search reindexed 23 catalog and shop policy pages fetched over HTTPS from
the branded domain. A protected preview with DeepSeek V4.1 Flash and the live
index cited the $6.95 shipping policy, answered an Alaska follow-up, prepared a
two-pliers confirmation, and refused counting. Production retained the IP
rate limit and shared daily cap. Turnstile displayed on the branded hostname
and rejected missing and invalid tokens.

### Expanded storefront

The expanded storefront deployed from [source `42c998d`](https://github.com/jaredchu/ai-workflow-chatbot/commit/42c998d293fe397e18e64f779030f82c56ca979c)
as Worker version `9c4dcee7-2b8a-4e91-a946-cd3f84bea086`. The public site serves 18 product
pages plus about, shipping, returns, privacy, and contact pages. AI Search
indexed all 23 pages fetched from the public site. The live-index preview
with DeepSeek V4.1 Flash cited the shipping page, kept context for an Alaska
follow-up, cited the pliers, and prepared a two-unit cart confirmation.
Browser checks verified Enter, Shift+Enter, composition handling, the
confirmed cart and mobile layout. Production retained Turnstile, the
10-per-minute rate limit, and the 200-turn daily cap.

### Public Turnstile release

The managed Turnstile deployment (`c988e21c-c62b-4acf-88bf-7ffb9bbbd2c8`)
served the public guide without an access code. Production rejected missing
and invalid tokens, Cloudflare confirmed the 10-per-minute IP limit and
200-turn shared daily cap, and the project owner confirmed the public
browser flow.

### Access-code release

On November 28, 2026, [source `21b1a4c`](https://github.com/jaredchu/ai-workflow-chatbot/commit/21b1a4ce2fc823d50ede1bff36840c6df5b9ae0e)
deployed to the [Lantern Cove storefront](https://ai-workflow-chatbot-search.viweb.workers.dev/)
as version `e5fd3723-ee21-4ff8-b585-98594239033c`. Cloudflare reported 100% of traffic
on this version. All six published product pages were fetched and indexed
in AI Search, and retrieval returned the public product URL from the index.
The hosted Worker used DeepSeek V4.1 Flash (`deepseek-flash`) to answer the
$64 Bank Bass kit question with a working product citation. It prepared a
two-kit confirmation and refused the counting request. In Chrome, the cart
stayed empty until confirmation and then showed both kits and the $128
subtotal. The storefront also passed the mobile layout check.

### Earlier mock release

On November 28, 2026, [source `db1d52e`](https://github.com/jaredchu/ai-workflow-chatbot/commit/db1d52efab6f530f9c0aecefe6d744b01ab70441)
deployed to the [access-code-protected Worker](https://ai-workflow-chatbot-search.viweb.workers.dev/)
as version `3c4db3b6-69ea-4006-8011-a0e0a5ae1fb9`. The hosted Worker
queried the real AI Search index and used mock generation. The hosted check
verified pond-bass and saltwater-pier recommendations with working catalog
citations, a contextual follow-up, and refusals for the counting request and
three variants. The final independent review and 33 local tests passed.
[README](../README.md) · [Support harness guide](support-harness.md)

## Publication

The [current reproduction guide](reproduce-my-workflow.md) uses Context Docs,
Agents Collab, ProcLease, and a task instruction for decision-changing checks.
The four-skill walkthrough preserves the original ProbeStep example.

The [GitHub repository](https://github.com/jaredchu/ai-workflow-chatbot) is
public. The tags `demo-start` and `demo-finished` mark the two walkthrough
snapshots. On November 28, 2026, all five live pages below were verified to
link directly to the same [four-skill workflow guide](workflow-guide.md),
including the new [two-index buying example](workflow-guide.md#see-both-ai-search-indexes-in-one-answer).

- [CV · Writing & experiments](https://cv.jaredchu.com/#writing-experiments).
  The guide has its own entry. The LiveChatAI case study text is unchanged.
- [Context Docs · Examples](https://context-docs.com/examples/#chatbot-workflow-title)
- [ProbeStep · Experiment notebook](https://probestep.com/#notebook)
- [Agents Collab · Notebook entries](https://agents-collab.com/#entries)
- [ProcLease · How it works](https://proclease.com/#how)

On November 29, 2026, the guide added a snapshot of the author's actual
Agents Collab settings alongside the reusable starter template.
[Profile snapshot](../examples/agents-collab.profile.2026-11-29.json)

The December 6 snapshot records the profile used for the later storefront
updates, including the R1-Team pairing of Astra and Neon.
[December 6 profile snapshot](../examples/agents-collab.profile.2026-12-06.json)

The December 12 snapshot records the author's updated profile. It adds Gemini
Carbon for review, routes Astra through FreeHand, and adds C-Team for writing.
[December 12 profile snapshot](../examples/agents-collab.profile.2026-12-12.json)

The [workflow reproduction guide](reproduce-my-workflow.md) records the coding
CLIs and skill setup, the Agents Collab profile and its named recipes, and
example prompts from project context through release
verification. Its [mock storefront quickstart](reproduce-my-workflow.md#quickstart-try-the-mock-storefront)
runs the local Worker with pinned Wrangler and the bundled catalog before the
collaboration setup.
