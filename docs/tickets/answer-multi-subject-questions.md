# Retrieve evidence for every subject in a compound shop question

**Status** Open · **Raised by** Astra

## Current behavior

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

## Next action

Add compound-query fixtures. Carry all approved topics into evidence
selection and reserve enough of the existing budget for each topic.
