# Expand the Lantern Cove catalog and price range

**Status** Deployed and verified · **Requested by** Project owner

## Original catalog

The fictional catalog had 18 products from $7.50 to $149. It included three
starter kits, four rods and reels, four line and tackle products, three
storage products, three lures, and one tool. Several buying paths offer just
one complete outfit even when shoppers have different skills, gear, or
budgets. [Catalog](../../worker/public/store/catalog.mjs) ·
[Additional products](../../worker/public/store/more-products.mjs)

## Scope

Add a substantially broader catalog with entry-level, midrange, and premium
choices for bank, pier, and surf fishing. Include replacement components,
compatible accessories, and alternatives to the existing full kits. An
initial planning target is at least 36 total SKUs, with a wider range than the
current catalog. Size the assortment against the real gaps in the existing
fictional product line.

## Done when

- Added SKUs have unique product pages, complete specs, sample prices, and
  matching catalog, sitemap, and citation entries.
- The native website index retrieves the new product pages. Playbook updates
  explain when the new options fit, and cite prices from the website index.
- Consultation checks cover budget and higher-priced alternatives in bank,
  pier, and surf fishing. Each recommendation fits the shopper’s constraints
  and links to an actual demo product.

## First batch

The approved 12 products bring the catalog to 30 SKUs from $4.50 to $205.
The $64 bank kit, $119 pier combo and $149 surf kit remain midrange
options. The new entry and premium outfits cover short bank casts versus
packability, mild versus strong pier current, and open-beach lure fishing
versus a heavier bait rig.
[First-batch catalog](../../worker/public/store/first-batch.mjs)

| Setting | Entry outfit | Premium outfit | Standalone addition |
| --- | --- | --- | --- |
| Bank | Pond Path Bass Outfit, $39 | Walk-In Bass Outfit, $129 | Pond Edge Jig Heads, $4.50 |
| Pier | Quiet Rail Outfit, $72 | Channel Rail Outfit, $169 | Rail Whiting Hooks, $4.75 |
| Surf | Trough Walker Outfit, $95 | Outer Bar Bait Outfit, $205 | Breakline Casting Spoon, $14 |

The three other products are a $14.95 shock leader, $11.95 sinker refill
and $16.95 sleeve for packed rod sections. Recommendations check the
fishing method and stated fit constraints before budget. The hook pack
checks size and bait, and the 1 oz spoon requires a lure-weight range.
Product pages establish price, specifications and package contents.
[Buying planner](../../worker/domain/buying.mjs)

The local Worker tests and Wrangler preview verified the 12 product
pages, storefront links, sitemap and structured data. The local API
passed entry and premium consultations in all three settings, the hook
and spoon fit checks, and a full-outfit request below the entry price.
The tests also exercised website and playbook search doubles.
[Worker tests](../../tests/worker-rag.test.mjs)

## Production verification

On 2026-11-29, the first batch deployed as Worker version
`44af928e-c605-42a7-b07a-5f343825f7fb` with 100% of production traffic.
All 12 product pages returned HTTP 200 and were listed in the public
sitemap. Each reached completed status in `lanterncove-website`. An AI
Search query for every product returned its canonical URL and current price.
The three revised buying playbooks were also indexed in the custom
Markdown instance.
[Deployed source `d121d8e`](https://github.com/jaredchu/ai-workflow-chatbot/commit/d121d8e80ec02725fbd1aafac75e1950afc4b571)

- The $4.75 standalone #4 pier hook pack was recommended for small bait
  pieces. The follow-up resolved the bait-size question.
- The $14 surf spoon fit a 1/2–2 oz lure rating at its published 1 oz
  weight. The bot ruled it out when the shopper reported 2 1/4 oz with
  added hardware.
- Entry and premium consultations cited the $39 and $129 bank outfits,
  the $72 and $169 pier outfits, and the $95 and $205 surf outfits.
  All six also cited the corresponding buying playbook. A full bank
  outfit under $20 still returned a budget fallback.

## Final six

The second batch brings the catalog to 36 products and fills the
remaining refill, replacement and landing gaps. [Second-batch catalog](../../worker/public/store/second-batch.mjs)

| Setting | Product | Sample price |
| --- | --- | --- |
| Bank | Alder Run Light Mono | $5.50 |
| Bank | Creekbend Spinner Refill | $8.95 |
| Pier | Slackwater Sinker Refill | $8.95 |
| Pier | Rail Reach Landing Net | $42 |
| Surf | Washline Single-Drop Rigs | $9.50 |
| Surf | Longstrand Bait Rod | $112 |

The planner stores the sinker weight, complete baited rig weight and
assembled lure weight separately, along with their corresponding ranges.
For a pier rod capped at 2 oz, it offers the light refill and tells the
shopper to weigh the whole rig. A 2 1/4 oz loaded rig exceeds that cap.
A sinker rating cannot establish the total casting range for a surf rig.
[Weight parsing](../../worker/domain/shopping-weights.mjs) ·
[Buying planner](../../worker/domain/buying.mjs)

The temporary Wrangler preview verified the six product pages, sitemap,
structured data, artwork, citations and fit-and-budget consultations.
The Worker tests also cover typed fit follow-ups after reload, the 2 oz
cap, an $8.94 budget for the $8.95 refill, wrong line strength, an
out-of-range spinner, a drop beyond the net's limit, and a surf rig
with only a sinker rating.
[Worker tests](../../tests/worker-rag.test.mjs)

## Final batch production verification

On 2026-11-29, the final six deployed as Worker version
`4cec67a2-8100-4d27-bc84-92acc0d85154` with 100% of production traffic.
All six URLs returned HTTP 200 and appeared in the public sitemap. Each
completed indexing in `lanterncove-website` and returned its canonical URL
and current price in a search. The updated bank, pier and surf playbooks
also completed indexing in the custom Markdown instance.
[Deployed source `b09d380`](https://github.com/jaredchu/ai-workflow-chatbot/commit/b09d380f1991b2085a5c4fe077ff141ec7f02254)

- For a pier rod capped at 2 oz, the bot cited the $8.95 Slackwater
  refill. It ruled out a 2 1/4 oz loaded rig and offered the refill
  again for a 1 1/4 oz rig with a 3/4 oz sinker. It asked the shopper to
  reweigh after changing the sinker. An $8.94 budget produced no offer.
- The bank chat cited the 4 lb mono and creek spinner at their listed
  prices. It ruled out the spinner when the rod's minimum moved to
  1/8 oz. The pier net fit a 15 ft drop and 6 lb fish. A 25 ft drop
  exceeded its working limit.
- The surf chat asked for the total casting range when given only a
  sinker rating. It then cited the pre-tied rigs and recommended the
  bait rod for a 3 3/4 oz loaded rig. A 5 1/4 oz load exceeded the
  bait rod's stated range.

The public client reached the daily limit for opening chats. The live
cases used an unexpired verification chat from the navigation and retry
release and reset shopping context between settings.
