# Retain shopper context in long conversations

**Status** Deployed and verified · **Requested by** Project owner

## Original behavior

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

## Baseline before the fix

A local Worker run reproduced three cases after the same-tab rollout.
It used `STOREFRONT=true`, `CHAT_PROVIDER=mock`, and
`KNOWLEDGE_SOURCE=ai-search`. A local search double returned the catalog
fixture, and a custom search double enabled the consultation path:

- After a cited Bank Bass kit answer, “What’s included?” returned a refusal
  with zero citations.
- A bank-fishing consultation respected a $50 budget when the shopper
  immediately supplied target and water conditions. Inserting a shipping
  question first lost the budget and let the next reply cite the $64 kit.
- After seven intervening grounded exchanges, an early $67 budget was absent
  from stored grounded history, search input, and generation input.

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

## Implementation and verification

Each Durable Object commits bounded shopper facts, the consultation step,
and verified product references alongside the completed reply. Policy
detours preserve the facts. A setting change within the same purchase keeps
the budget and clears setting-specific details. An explicit new purchase
clears the shopping facts and the prompt history from the old purchase.
Product follow-ups with an unclear reference ask which item the shopper means.

The [Worker regressions](../../tests/worker-rag.test.mjs) cover the three
baseline cases and the product-plus-playbook variant. They also exercise
budget correction, switching settings, starting a new purchase, older
stored chats, an interrupted write, and replay without another update.
The consultation tests use local primary and custom AI Search doubles. A
stubbed provider captures the long-chat generation prompt.

## Production verification

On 2026-11-28, [source `a00acc6`](https://github.com/jaredchu/ai-workflow-chatbot/commit/a00acc688a92fdce2fed8da292f487aa7d9eb680)
deployed as Worker version `c3de53c2-d46b-4ece-b88f-a25d4bdd740a` with 100% of
traffic. The public DeepSeek and AI Search chat passed three checks:

- After seven grounded product exchanges and a shipping detour, a $50
  budget still ruled out the $64 Bank Bass kit. Raising the budget to $80
  returned the kit with its product page and the bank-fishing playbook.
- A separate bank consultation kept its $50 budget while answering an
  intervening shipping question. The shipping reply cited the policy and
  gave the $6.95 sample rate. The next reply resumed the consultation.
- “What’s included?” after the two-source recommendation gave the kit’s
  actual package contents. “Is it in stock?” then confirmed sample
  availability. Both replies cited the kit page.
