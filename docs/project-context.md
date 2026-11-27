# Project context

A fictional support chatbot demonstrates one change in a four-skill workflow.
It runs locally and defaults to deterministic mock replies. LiveChatAI is
separate work described on the author's CV.

## Decision

The starter answers one message at a time. Before adding follow-ups, check
whether sending the first user and assistant messages alongside the next
question gives the provider enough context. Keep the transcript under the
app's control. Provider credentials belong on the server.

## Acceptance criteria

- After the export question, the empty-project follow-up uses that context.
- The mock fails the first send of that follow-up. Retry resolves it without a
  second user bubble or a duplicate turn in the request history.
- A new chat starts with fresh context.
- Tests and the leased browser preview run in mock mode. Cleanup is verified.

## Progress

Starter → conversation probe → implement and review → preview → verify cleanup.

**Next action** Run the two-turn probe against the mock and use the result to
choose the request contract.
