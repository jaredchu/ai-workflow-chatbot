# Retain shopper context in long conversations

**Status** Open · **Requested by** Project owner

## Current behavior

The Worker stores up to 12 recent grounded messages, sends up to four previous
messages to search, and sends up to six to answer generation. A local check
showed that an early bank-fishing and budget constraint left all three windows
after seven intervening exchanges. Clarifying turns sit outside grounded
history. A policy detour can also clear the pending buying context because
the code reads that context only from the last non-casual turn.
[Context limits](../../worker/src/config.mjs) ·
[Conversation routing and storage](../../worker/src/conversation.mjs)

Opus and Astra traced follow-up failures to missing structured state. Opus
also found that a short follow-up such as “What’s included?” can enter the
casual route even immediately after a grounded product answer. The route
that uses a previous citation activates only after a one-source answer.
[Scope classification](../../worker/src/scope.mjs) ·
[Storefront routing](../../worker/domain/store.mjs)

## Done when

- An early budget, target species, setting, and existing outfit survive at
  least seven grounded exchanges and a shipping detour within the existing
  turn limit. A later correction takes precedence over the earlier value.
- Product follow-ups such as “What’s included?” and “Is it in stock?” resolve
  to the right cited SKU after an answer with one source or both the product
  page and playbook. Ambiguous references get a clarification.
- A pending consultation can resume after a policy detour. A shopper can
  switch subjects explicitly, and New chat clears the prior session’s facts.
- Regression checks cover bounded prompts, grounded citations, saved state
  after a restart, retry replay, and conversation isolation.

## Next action

Reproduce the short follow-up and long conversation in Worker tests. Design
bounded state for active subjects, confirmed shopper constraints, and pending
consultations that the search and answer paths can both use.
