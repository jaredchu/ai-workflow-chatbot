# Cloudflare RAG chatbot boilerplate

A single Cloudflare Worker that answers questions from an approved document
set and cites its sources. It runs with Durable Object conversations,
Cloudflare AI Search retrieval, and OpenAI or DeepSeek Chat Completions. The
sample is **Lantern Cove Tackle**, a fictional tackle shop with 18 detailed
product pages, five shop information pages, a browser-local cart, and a
shopping assistant. The default mode
uses the bundled catalog and deterministic mock replies and needs no keys.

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

Open `http://localhost:8787/` and choose **Ask the guide**. Try “What tackle
would you recommend for bass from the bank?” and “What about something
cheaper?” Open a cited product page for its specifications and stock.
Use Enter to send a message and Shift+Enter to add a line.
Ask “Add two Bank Bass kits to my cart” and confirm using the button in the
reply. Open **Cart** to change quantities or remove items. This demo stores
the cart in the browser and ends before checkout.

For a retry check, launch `wrangler dev --var MOCK_FAIL_FIRST_ATTEMPT:true`.
Each in-scope search-and-answer turn fails once, then can be retried.
A new chat starts with fresh conversation history.

To host this credential-free version on Cloudflare, first build the pages with
your public origin as shown below, then run `wrangler deploy` from the checkout. The command deploys the Worker, assets, and its
Durable Object migration together.

## How a message is handled

1. The Worker checks request origin, size, rate, and chat access. Public chat
   can require a server-verified Turnstile challenge when opening each chat.
2. The conversation checks purpose before calling upstream services. It can
   refuse unrelated requests, clarify an ambiguous request, or offer a cart
   action for a known product. Only the shopper's confirmation changes the
   cart.
3. For knowledge questions, the conversation reserves one turn from the
   shared daily budget before searching. It accepts up to four catalog chunks
   from AI Search or the local fixture.
4. The model selects up to two exact quotes and citation IDs. The Worker
   checks both and uses approved product paths for source links and the
   corresponding cart options.
5. Retrying uses the same turn ID. A completed turn returns the saved reply.

Details and acceptance checks are in the
[support harness guide](docs/support-harness.md).

<a id="reuse-it-as-a-chatbot-starter"></a>

## Deploy to Cloudflare

1. Set `env.live.name` to your Worker name and `env.live.vars.STOREFRONT_ORIGIN`
   to its public origin. Build
   the pages, canonical links, and sitemap for that same origin.

   ```sh
   STOREFRONT_ORIGIN=https://shop.example.com node scripts/build-storefront.mjs
   ```

2. Create an AI Search instance named `tackle-shop-expanded`. For a domain
   onboarded to the same Cloudflare account, choose the website data source
   with `/sitemap.xml`. The sitemap lists products and shop information pages.
   Set the content selector to `.index-content` to focus on page content. For a
   `workers.dev` address, start with an empty instance. After deploying,
   run the site sync in step 4 to index the rendered product and shop pages.
   [Cloudflare website data source](https://developers.cloudflare.com/ai-search/configuration/data-source/website/)
3. The live config defaults to DeepSeek V4.1 Flash (`deepseek-flash`).
   To use OpenAI, set `CHAT_PROVIDER=openai` and its exact Chat Completions
   model ID in `CHAT_MODEL`. Set the provider secret. For public chat,
   create a managed Turnstile widget for your deployed hostname and set
   `TURNSTILE_SITE_KEY`, `TURNSTILE_HOSTNAME`,
   `TURNSTILE_REQUIRED=true`, and `CHAT_ACCESS_MODE=turnstile` in
   `env.live.vars`.

   ```sh
   wrangler secret put DEEPSEEK_API_KEY --env live
   wrangler secret put TURNSTILE_SECRET_KEY --env live
   wrangler deploy --env live
   ```

4. For the site-sync route, supply `CLOUDFLARE_ACCOUNT_ID`,
   `CLOUDFLARE_API_TOKEN` with AI Search Edit and Run, and `AI_SEARCH_INSTANCE`
   in your shell environment. The script fetches the deployed sitemap and
   each catalog and shop page, then uploads Markdown extracted from its
   structured data. Use `--out <folder>` instead of `--upload`
   to review the extracted files first. Repeat the sync after changing the
   published catalog.

   ```sh
   AI_SEARCH_INSTANCE=tackle-shop-expanded node scripts/sync-store-search.mjs https://shop.example.com --upload
   ```

5. Wait until AI Search has indexed the product pages. Ask the live guide
   about the Bank Bass Spinning Kit and check that it cites the product
   page. Ask it to count from 1 to 1000 and check for a refusal, then try
   a cart confirmation.

To restrict chat to testers, set `CHAT_ACCESS_MODE=code` and
`TURNSTILE_REQUIRED=false`, then configure the `CHAT_ACCESS_CODE`
Worker secret. Both modes use the same rate limit and daily upstream cap.

For a local test against your account's index, copy
[the example](.dev.vars.example) to `.dev.vars.live` and set the provider
key and a local access code. Start the Worker in local code mode because
the public widget is scoped to the deployed hostname.

```sh
wrangler dev --env live --var CHAT_ACCESS_MODE:code --var TURNSTILE_REQUIRED:false
```

## Adapt it to another domain

- Replace `worker/domain/scope.mjs` with your assistant name, domain terms,
  follow-up terms, refusal and fallback text, and sample prompts.
- Update `worker/public/store/catalog.mjs` with your products, specifications,
  stock, and prices. Set the assistant’s cart aliases in `worker/domain/store.mjs`
  and update the storefront template and photos.
- Rebuild and publish the site. Recrawl or sync it into your AI Search
  instance and set its `instance_name` in `wrangler.jsonc`.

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
Live chat requires access-code or Turnstile verification. The Worker reserves
a turn from a shared UTC-day budget before search or generation (200 per day
by default). Live generation sends recent turns and retrieved excerpts to the
selected provider.
