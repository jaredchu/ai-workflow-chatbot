# Route plain-language catalog questions to product search

**Status** Deployed and verified · **Raised by** Opus and Astra

## Original behavior

Local checks confirmed that “Do you sell pliers?”, “Any storage options?”,
and “Tell me about the Silverwake set” classify as unrelated and miss direct
product matching. The fixed scope list omits common product and category
words, and direct matching expects a small set of question formats. The
live casual route cannot provide grounded shop facts.
[Scope vocabulary](../../worker/domain/scope.mjs) ·
[Product names and aliases](../../worker/domain/store.mjs)

## Baseline before the fix

After the long-conversation rollout, a fresh mock Worker chat for each
question reproduced the failures. “Do you sell pliers?”, “Any storage
options?”, “Tell me about the Silverwake set”, and “Do you have sleeves?”
all returned a refusal with zero search calls. “How much is the Silverwake
set?” called the catalog once and cited its product page. The counting
control refused before search.

## Done when

- Fresh conversations locate and cite the correct pages for plain-language
  questions about pliers, sleeves, organizers, and named product variants.
- Category questions reach retrieval. An ambiguous shorthand asks a useful
  clarifying question instead of producing a mismatched recommendation.
- New catalog entries can participate in discovery through their shared
  names, aliases, or categories. Genuine small talk and the counting, math,
  and coding refusals still follow their existing routes.

## Implementation and verification

The [storefront resolver](../../worker/domain/catalog-discovery.mjs) matches
complete shopping subjects against product names, SKUs, aliases, and
categories. Product searches use the canonical name. Category searches
include up to four product names and accept evidence only from category
members. “Rods” and “reels” use the shared Rods & reels category.
Shared shorthand asks the shopper to choose before search. The choice
preserves an already requested attribute such as stock. A definite
follow-up such as “Is the reel in stock?” uses the previously cited reel
when the reference is unique.

Explicit cart and policy requests and fixed refusals retain precedence.
A clear catalog subject takes precedence over the previous shipping topic.
Short follow-ups that match an open buying consultation or the care note
continue that route.

The [Worker tests](../../tests/worker-rag.test.mjs) check exact product
citations, category eligibility, clarification without search, missing
evidence, and existing routes. They use the catalog fixture with both the
mock provider and stubbed DeepSeek responses.

## Production verification

On 2026-11-28, [source `b54088d`](https://github.com/jaredchu/ai-workflow-chatbot/commit/b54088d65eab60d3490928f11064197f40293206)
deployed as Worker version `47f5b436-a84f-4036-b22a-5f125abe2085` with 100% of
traffic. The public DeepSeek and AI Search chat passed these checks:

- Pliers, the Silverwake set, sleeves, organizers, and the Tideglass reel
  each cited the requested product. “Is the reel in stock?” confirmed the
  Tideglass reel’s sample availability and cited the same page.
- “Any storage options?” cited the Cove Pocket Organizer and Camp Cove
  Tackle Tray. “Do you sell rods?” cited the Drift Spinning Rod.
- “Harbor” and “Dockside” each prompted for a choice and supplied no
  citation or cart offer. “The pliers” resolved the pending Dockside stock
  question and cited the pliers page.
