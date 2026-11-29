# Expand the Lantern Cove catalog and price range

**Status** First batch verified locally · **Requested by** Project owner

## Original catalog

The fictional catalog has 18 products from $7.50 to $149. It includes three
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

## Remaining work

After deployment, verify retrieval of all 12 new pages in native website
AI Search and repeat the live consultations. Plan the remaining six
products against gaps that the consultation checks uncover.
