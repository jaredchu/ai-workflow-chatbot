# Keep relevant catalog products in the search evidence window

**Status** Implemented locally · **Raised by** Opus

## Original behavior

The Worker asks for four chunks and applies its allowed product or policy
keys after that limit. Multiple chunks from one product can occupy all four
slots. A local binding stub showed that four chunks from an unrelated item
can crowd out the approved SKU at rank five and produce no evidence. The
preview fixture also splits a product into several chunks. The current live
ranking for individual prompts was outside this review.
[Retrieval](../../worker/src/retrieval.mjs) ·
[Evidence limits](../../worker/src/config.mjs) ·
[Quote verification](../../worker/src/answer.mjs)

## Baseline after the discovery rollout

- A named pliers query retained zero chunks when the eligible product was
  ranked fifth behind four chunks from an unrelated product.
- A sleeve-and-tray comparison retained four chunks from the sleeve page.
  The tray was ranked fifth and did not reach verification.
- The real local Storage fixture retained four chunks from two distinct
  product pages. Rewriting the query with canonical names still left the
  third eligible Storage page outside the window.

## Done when

- A named SKU retains eligible evidence in a regression case where several
  unrelated chunks outrank it.
- Comparisons retrieve distinct eligible products, even when one product
  has several highly ranked chunks. Listing and cheapest-product examples
  return supported catalog options and working product links.
- The search, evidence, and model budgets stay bounded. Every retained
  excerpt and citation still passes server-side source approval.

## Website filter probe

The website binding returned no matches for a product slug or short product
URL in `filename`. A `folder` equality filter selected the sleeve URL and
the first 64 UTF-8 bytes of the pliers URL. A compound `$in` filter returned
exactly both pages. The 24 sitemap URLs had no prefix collision in the probe.
[Filtering](https://developers.cloudflare.com/ai-search/configuration/retrieval/filtering/) ·
[Metadata attributes](https://developers.cloudflare.com/ai-search/configuration/indexing/metadata/)

## Implementation and verification

The Worker builds `folder` values from approved canonical URLs when the
native website filter is enabled. If a value is unavailable or shares a
prefix with another catalog page, the Worker uses the bounded unfiltered
query for that turn. The source allowlist still checks each returned key.
The upload-only rollback uses unfiltered search.

Storefront product search examines up to 12 candidates and selects one
excerpt per product before filling spare slots. Final evidence remains
limited to four excerpts and 4,000 characters, including any reserved
custom Markdown excerpt. The custom binding keeps its separate allowlist
and search settings.

A comparison requires evidence from both resolved products. Category
listings can cite two distinct options. A cheapest request uses the
category’s catalog prices to select a product and checks its quoted price.
A lowest-price request for an individual rod or reel excludes complete kits.
“Cheapest spinning reel” also restricts the selection to spinning reels.
The [Worker tests](../../tests/worker-rag.test.mjs) cover those routes,
rank-five and rank-eleven evidence, unsafe prefixes, duplicate chunks,
missing evidence, and search and evidence limits.
