# Project context

This repository is a Cloudflare RAG chatbot boilerplate. Its sample domain is
a fictional fishing tackle shop. It began as an example of using four skills to
deliver a feature, and that walkthrough is kept as a
[historical guide](workflow-guide.md) with the original Node.js demo in
`server.mjs`. Both default to deterministic mock replies. The LiveChatAI
integration on the author's CV is a separate project.

## Decisions

- Own conversation history on the server. The ProbeStep comparison showed
  that the earlier export exchange resolved the ambiguous follow-up.
- Reuse one turn ID on retry. Save each user and assistant pair after a
  successful answer and return the saved reply for repeats of a finished turn.
- Keep the mock as the default. The OpenAI and DeepSeek adapters in
  `src/providers.mjs` serve both the Node demo and the Worker, using
  credentials from the server environment.
- Use a single Worker with static assets and one Durable Object per
  conversation. Decide scope in application code before retrieval or
  generation. Require cited JSON answers and map citations to the catalog
  manifest on the server.
- Use the same public Markdown files for the fixture retriever and the AI
  Search index. Live mode never substitutes the mock or the fixture.
- Require an access code and bind a rate limiter in the live environment.
  Don't add a Deploy to Cloudflare button until the first-deploy flow is
  verified.

## Acceptance criteria

- Worker: isolated durable sessions, contextual follow-ups, bounded retry with
  a stable turn ID, and citations that open the catalog files.
- Unrelated requests, including counting requests in fishing wording, are
  refused without search or generation. Missing evidence or invalid citations
  produce a fallback.
- `wrangler dev` runs with no keys. The live environment deploys after the
  documented AI Search, secret, and model setup.
- The original walkthrough: the empty-project follow-up uses the export
  context, retry leaves one user bubble, a new chat starts fresh, and a failed
  example request preserves an existing draft.

## Progress

The original walkthrough is locally verified.
[Walkthrough results](walkthrough-result.md) · [Four-skill guide](workflow-guide.md)

The Worker runs locally with Durable Objects and the bundled catalog. Cloudflare
AI Search indexed the six sample catalog documents. The Worker also returned
cited recommendations using that index and mock generation during local
validation. Provider request formats are covered with stubs.

## Hosted verification

On November 28, 2026, [source `db1d52e`](https://github.com/jaredchu/ai-workflow-chatbot/commit/db1d52efab6f530f9c0aecefe6d744b01ab70441)
deployed to the [access-code-protected Worker](https://ai-workflow-chatbot-search.viweb.workers.dev/)
as version `3c4db3b6-69ea-4006-8011-a0e0a5ae1fb9`. The hosted Worker
queried the real AI Search index and used mock generation. The hosted check
verified pond-bass and saltwater-pier recommendations with working catalog
citations, a contextual follow-up, and refusals for the counting request and
three variants. The final independent review and 33 local tests passed.
[README](../README.md) · [Support harness guide](support-harness.md)

## Publication

The [GitHub repository](https://github.com/jaredchu/ai-workflow-chatbot) is
public. The tags `demo-start` and `demo-finished` mark the two walkthrough
snapshots. On November 28, 2026, the guide link was verified on the following
live pages. Those pages link to the repository README, which links to the
four-skill guide at the top.

- [CV · Writing & experiments](https://cv.jaredchu.com/#writing-experiments).
  The guide has its own entry. The LiveChatAI case study text is unchanged.
- [Context Docs · Examples](https://context-docs.com/examples/#chatbot-workflow-title)
- [ProbeStep · Experiment notebook](https://probestep.com/#notebook)
- [Agents Collab · Notebook entries](https://agents-collab.com/#entries)
- [ProcLease · How it works](https://proclease.com/#how)
