# Honor component requests before choosing a full kit

**Status** Open · **Raised by** Astra

## Current behavior

A local check confirmed that “Which lures should I buy for bank fishing for
bass under $20?” returns a budget fallback before retrieval. The bank buying
profile chooses the $64 Bank Bass Spinning Kit as a full outfit, although
the catalog lists the $7.50 Pond Edge Paddletails for pond bass.
[Buying profiles](../../worker/domain/buying.mjs) ·
[Pond Edge Paddletails](../../worker/public/store/more-products.mjs)

## Done when

- The under-$20 question retrieves a suitable in-budget lure and cites its
  product page. The guide explains any hooks or other pieces sold separately
  when the verified product information supports it.
- An explicit full-outfit request still checks the price of the whole setup.
  A shopper who already owns gear can ask about a compatible component, and
  the guide asks for a missing rating when fit cannot be established.
- Regression cases cover bank, pier, and surf so an accessory request never
  falls into a full-kit budget decision by default.

## Next action

Test the full Worker route with both search bindings enabled. Preserve
component intent through the buying profile and retrieval step.
