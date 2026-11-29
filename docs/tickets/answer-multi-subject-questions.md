# Retrieve evidence for every subject in a compound shop question

**Status** Implemented and verified locally · **Raised by** Astra

## Original behavior

A local check confirmed that “What are your shipping and return policies?”
selects returns alone. The ordered policy matcher stops at the first match,
and the Worker narrows allowed search results to that policy. The same
restriction can hide product evidence when a shopper also asks about
shipping in the same message.
[Policy matching](../../worker/domain/store.mjs) ·
[Search source selection](../../worker/src/conversation.mjs)

## Done when

- A combined shipping and returns question answers both parts and cites the
  two policy pages. A question covering a named product and standard
  shipping cites both the product and shipping pages.
- Each part is grounded in its own approved evidence. If evidence is missing
  for one part, the guide identifies the gap and answers the supported part.
- Existing single-policy follow-ups, including the Alaska shipping example,
  and the bounded retrieval and answer checks still pass.

## Local verification

The Worker runs two targeted primary searches in parallel for two clear shop
subjects. Each lookup keeps up to two excerpts and 2,000 characters from its
approved page. The turn uses the existing paid-attempt reservation and cites
one verified answer per subject. If only one subject is supported, the guide
answers it and identifies the gap or asks which product the shopper meant.

The local Wrangler preview cited Shipping and Returns for the $6.95 rate
and 30-day return window, then cited Shipping alone for “Thanks! What about
Alaska?” The $69.50 Tideglass reel and shipping each had their own citation.
The preview also verified that the reel remains the stock referent, ambiguous
Dockside shorthand leaves the shipping answer intact, and an unsupported
destination leaves the returns answer intact.

All 111 tests passed. The [Worker regressions](../../tests/worker-rag.test.mjs)
cover native folder filters, the combined candidate budget, per-source
verification, and retry and replay after a search outage.

## Next action

Deploy and verify both compound answers and the Alaska follow-up against the
live website index.
