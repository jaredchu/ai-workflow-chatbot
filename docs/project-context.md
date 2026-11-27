# Project context

This fictional support chatbot is a runnable starter and an example of using
four skills to deliver a feature. It runs locally and defaults to deterministic
mock replies. The LiveChatAI integration on the author's CV is a separate project.

## Decisions

- Own conversation history on the server. The ProbeStep comparison showed
  that the earlier export exchange resolved the ambiguous follow-up.
- Reuse one turn ID on retry. Save each user and assistant pair after a
  successful answer and return the saved reply for repeats of a finished turn.
- Keep the mock as the default. The optional OpenAI and DeepSeek adapters use
  provider credentials from the server environment.

## Acceptance criteria

- After the export question, the empty-project follow-up uses that context.
- The mock fails the first send of that follow-up. Retry resolves it without a
  second user bubble or a duplicate turn in the request history.
- A new chat starts with fresh context.
- A failed example request preserves an existing draft.
- The tests and leased browser preview verify this behavior in mock mode.
  Cleanup leaves the preview URL unreachable.

## Progress

The walkthrough is locally verified. The guide includes a sanitized profile,
the temporary preview steps, and instructions for reusing the starter with
mock, OpenAI, or DeepSeek providers.
[Walkthrough results](walkthrough-result.md) · [Guide](../README.md)

## Publication

The [GitHub repository](https://github.com/jaredchu/ai-workflow-chatbot) is
public. The tags `demo-start` and `demo-finished` mark the two walkthrough
snapshots. On November 28, 2026, the guide link was verified on the following
live pages.

- [CV · Writing & experiments](https://cv.jaredchu.com/#writing-experiments).
  The guide has its own entry. The LiveChatAI case study text is unchanged.
- [Context Docs · Examples](https://context-docs.com/examples/#chatbot-workflow-title)
- [ProbeStep · Experiment notebook](https://probestep.com/#notebook)
- [Agents Collab · Notebook entries](https://agents-collab.com/#entries)
- [ProcLease · How it works](https://proclease.com/#how)
