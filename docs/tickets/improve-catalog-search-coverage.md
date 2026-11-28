# Keep relevant catalog products in the search evidence window

**Status** Open · **Raised by** Opus

## Current behavior

The Worker asks for four chunks and applies its allowed product or policy
keys after that limit. Multiple chunks from one product can occupy all four
slots. A local binding stub showed that four chunks from an unrelated item
can crowd out the approved SKU at rank five and produce no evidence. The
preview fixture also splits a product into several chunks. The current live
ranking for individual prompts was outside this review.
[Retrieval](../../worker/src/retrieval.mjs) ·
[Evidence limits](../../worker/src/config.mjs) ·
[Quote verification](../../worker/src/answer.mjs)

## Done when

- A named SKU retains eligible evidence in a regression case where several
  unrelated chunks outrank it.
- Comparisons retrieve distinct eligible products, even when one product
  has several highly ranked chunks. Listing and cheapest-product examples
  return supported catalog options and working product links.
- The search, evidence, and model budgets stay bounded. Every retained
  excerpt and citation still passes server-side source approval.

## Next action

Check which source filters the live binding supports. Compare targeted
filtering or bounded over-fetching with per-document selection, using the
sparse-result and duplicate-chunk reproductions as the baseline.
