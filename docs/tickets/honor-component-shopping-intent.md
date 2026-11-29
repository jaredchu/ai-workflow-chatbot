# Honor component requests before choosing a full kit

**Status** Implemented and verified locally · **Raised by** Astra

## Original behavior

A local check confirmed that “Which lures should I buy for bank fishing for
bass under $20?” returns a budget fallback before retrieval. The bank buying
profile chooses the $64 Bank Bass Spinning Kit as a full outfit, although
the catalog lists the $7.50 Pond Edge Paddletails for pond bass.
[Buying profiles](../../worker/domain/buying.mjs) ·
[Pond Edge Paddletails](../../worker/public/store/more-products.mjs)

## Baseline after the evidence rollout

A local Worker with the mock provider and separate website and custom
search doubles reproduced the behavior in fresh chats:

- The under-$20 bank-lure request and an under-$20 open-beach surf-lure
  request both rejected a full setup on budget before either search ran.
- A pier hook request for whiting under $25 asked about buying a whole
  saltwater outfit before either search ran.
- A full-outfit bank request under $20 correctly returned the budget
  fallback. Asking for the Pond Edge Paddletail Pack by name retrieved one
  catalog result and cited its $7.50 product page.

## Done when

- The under-$20 question retrieves a suitable in-budget lure and cites its
  product page. The guide explains any hooks or other pieces sold separately
  when the verified product information supports it.
- An explicit full-outfit request still checks the price of the whole setup.
  A shopper who already owns gear can ask about a compatible component, and
  the guide asks for a missing rating when fit cannot be established.
- Regression cases cover bank, pier, and surf so an accessory request never
  falls into a full-kit budget decision by default.

## Implementation and verification

The buying planner records the requested component separately from gear
ownership. It keeps the component and budget through detours and reloads.
A setting change within the same purchase retains the component and budget
and clears the earlier fit details. An explicit new purchase clears the
earlier purchase facts. Full-outfit requests use the whole-setup price.

The default bank bass lure is the $7.50 Pond Edge Paddletail pack, with its
separately sold hook disclosed. Fit checks accept fractional rod ratings
and use a published lure weight or ask for the assembled weight. For pier
hooks, the $12.50 Pier Terminal Tackle Set is a conditional bundle. The
bot asks about hook size and checks the loaded rig weight when asked about
rod fit. For open-beach surf lures, the bot reports the current catalog gap.
[Catalog expansion ticket](expand-storefront-catalog.md)

Selected components use the existing bounded product retrieval. The bot
requires a matching product price and supporting specifications or package
details before it cites the page and offers the item. The pier playbook can
supplement the conditional guidance when its approved text is retrieved.
The [Worker regressions](../../tests/worker-rag.test.mjs) cover the bundled
fixture, native website and upload search doubles, missing or stale
evidence, fit and budget follow-ups, and the full-outfit controls.

## Next action

Verify the bank, pier, surf, and full-outfit cases in the public chat after
deployment, including the product links and a fit follow-up.
