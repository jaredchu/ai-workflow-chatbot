# Cloudflare RAG chatbot boilerplate

A single Cloudflare Worker that answers questions from an approved document
set and cites its sources. It runs with Durable Object conversations,
Cloudflare AI Search retrieval, and OpenAI or DeepSeek Chat Completions. The
sample domain is **Lantern Cove Tackle**, a fictional fishing tackle shop with
an invented catalog. The default mode needs no keys. It retrieves from the
bundled catalog and writes deterministic mock replies.

**Looking for the four-skill guide?** It is in
[How I work with AI on a chatbot feature](docs/workflow-guide.md).
**The LiveChatAI integration on my CV is a separate project.**

## The four-skill walkthrough

This repository started as a walkthrough of Context Docs, ProbeStep, Agents
Collab, and ProcLease on a small Node.js support chatbot. The
[full guide](docs/workflow-guide.md) and its
[results](docs/walkthrough-result.md) are preserved. The tags `demo-start` and
`demo-finished` still mark the two snapshots. The Node demo still runs with
`node server.mjs`.

## Run it locally

Use Node.js 24 for the tests and a pinned Wrangler for the Worker. The project
has no npm dependencies.

```sh
npm install -g wrangler@4.113.0
node --test
wrangler dev
```

Open `http://localhost:8787/`. The header shows **Provider: Mock replies** and
**Knowledge: Bundled catalog**. Try the two sample questions, then ask
**What about something cheaper?** after the pier question. Each answer quotes
the catalog and links to the cited Markdown files. **New chat** starts with no
context, so the same follow-up gets a clarifying question. To see **Retry**,
run `wrangler dev --var MOCK_FAIL_FIRST_ATTEMPT:true`. The first attempt of
each in-scope message then fails once.

To host this credential-free version on Cloudflare, run `wrangler deploy`
from the same checkout. The command deploys the Worker, assets, and its
Durable Object migration together.

## How a message is handled

1. The Worker checks setup, the access code (live only), the rate limiter (if
   bound), and the request size. Then it forwards the turn to the
   conversation's Durable Object.
2. The Durable Object classifies scope as `in_scope`, `off_topic`, or
   `needs_clarification`. Refusals and clarifications are answered from
   server-owned text with no search or model call.
3. It retrieves up to 4 chunks with `SUPPORT_SEARCH.search()` (or the
   fixture retriever) and keeps only chunks whose `item.key` is in the
   catalog manifest. With no usable chunks, it returns the fallback.
4. The model selects up to two exact quotes and returns their citation IDs.
   The app verifies the quotes against the cited excerpts and renders links
   from the catalog manifest. Unsupported text and citations trigger the
   knowledge fallback.
5. A successful turn is saved in one storage write. Retrying a turn ID reuses
   the pending record. Repeating a completed turn returns the saved reply.
   Exhausted turn IDs retain their terminal status.

Details and acceptance checks are in the
[support harness guide](docs/support-harness.md).

<a id="reuse-it-as-a-chatbot-starter"></a>

## Deploy the live version

The live environment (`env.live` in `wrangler.jsonc`) uses AI Search, a real
provider, a required access code, and a rate-limit binding. Its config is
committed without keys, account IDs, or a model.

1. **Create the index.** In the Cloudflare dashboard, open **AI Search** and
   create an instance named `tackle-shop-catalog`. Upload the six files from
   `worker/public/catalog/` as items. Keep their file names, because each item
   key must match a key in `worker/domain/catalog.mjs`. Wait until indexing
   finishes, then search for `pier braid leader` in the dashboard and confirm
   `fishing-line-guide.md` is returned. Adjust the match threshold under
   [retrieval settings](https://developers.cloudflare.com/ai-search/configuration/retrieval/result-controls/)
   if unrelated queries return chunks.
   [Workers binding](https://developers.cloudflare.com/ai-search/api/migration/workers-binding/)
2. **Choose the model.** Set `CHAT_PROVIDER` (`openai` or `deepseek`) and
   `CHAT_MODEL` (the exact Chat Completions model ID) under `env.live.vars`,
   or pass `--var CHAT_PROVIDER:deepseek --var CHAT_MODEL:<model-id>` to
   `wrangler deploy`.
3. **Add secrets.** Use a long random access code and share it only with
   testers.

   ```sh
   wrangler secret put OPENAI_API_KEY --env live   # or DEEPSEEK_API_KEY
   wrangler secret put CHAT_ACCESS_CODE --env live
   ```

4. **Deploy and check.** Run `wrangler deploy --env live`. Open the Worker
   URL, enter the access code, and confirm the header shows the provider and
   **Knowledge: AI Search**. Ask the pier question and then “What about
   something cheaper?” Open a citation from each answer. If all answers return
   the knowledge fallback, compare the indexed item keys with the manifest.

If a binding, key, model, or access code is missing, the live app reports which
setting is missing. For a local test against your real index, configure
`.dev.vars.live` from [the example](.dev.vars.example) and run
`wrangler dev --env live`. Its AI Search binding connects to your Cloudflare
account while the Worker runs locally.

## Adapt it to another domain

- Replace `worker/domain/scope.mjs` with your assistant name, domain terms,
  follow-up terms, refusal and fallback text, and sample prompts.
- Replace the Markdown files in `worker/public/catalog/` and list them in
  `worker/domain/catalog.mjs` with a title and same-origin path.
- Upload the same files to your AI Search instance and rename
  `instance_name` in `wrangler.jsonc`.

The scope engine, retrieval adapter, and provider adapter contain no
shop-specific rules. Update the domain tables in `tests/worker-rag.test.mjs`
to match your documents.

## Privacy and limits

A conversation ID is a random bearer capability. Anyone with the ID can
continue that chat, so don't put personal information in the sample. Each
conversation is deleted by a Durable Object alarm after
`CONVERSATION_TTL_HOURS` (default 24). A chat is limited to 30 messages and 4
attempts per message. Requests are limited to 8 KB and messages to 1,000
characters. The Worker limits new chats and messages per IP in each Cloudflare
location. The demo allows 30 per minute and the live environment allows 10.
Paid requests also require the access code. Live requests send the recent turns
and retrieved excerpts to the selected provider.
