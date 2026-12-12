# Cloudflare Workers RAG chatbot starter

Build a storefront chatbot that answers from your own product and policy
pages and links shoppers to its sources. The starter runs as a single
Cloudflare Worker with AI Search, Durable Object conversations, and OpenAI
or DeepSeek for generation.

[Try the live storefront](https://lanterncove.jaredchu.com/) ·
[Read the four-skill workflow guide](docs/workflow-guide.md) ·
[See the deployment checks](docs/project-context.md#hosted-verification)

![A customer asks, “I fish from the bank. What should I get?” The robot shop assistant consults the catalog and replies, “The Bank Bass kit. No loan required.”](docs/assets/lantern-cove-shop-assistant-comic.jpg)

**Lantern Cove Tackle** is a fictional shop with 36 products, five shop
information pages, and a browser-local cart. Ask what standard shipping
costs, then follow up with “What about Alaska?” The guide cites the sample
shipping policy in both answers. Ask it to add two Bank Bass kits and
confirm the quantity before the cart changes. The demo ends at the cart.

## The four-skill walkthrough

I used Context Docs, ProbeStep, Agents Collab, and ProcLease to build and
verify this feature. The historical [workflow guide](docs/workflow-guide.md) starts with
the live shop and includes the original Node.js support-chat exercise.
The tags `demo-start` and `demo-finished` mark that exercise's snapshots.
**The LiveChatAI integration on my CV is a separate project.**

[Reproduce my current Codex-led setup](docs/reproduce-my-workflow.md) with
Context Docs, Agents Collab, and ProcLease. The guide includes example prompts
and my [December 12 collaboration profile](examples/agents-collab.profile.2026-12-12.json).

## Run it locally

Use Node.js 24 and the pinned Wrangler version below. The project has no npm
dependencies. Local mode uses the bundled catalog and deterministic mock
replies, so you can run it without credentials.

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
the cart in the browser and ends before checkout. Cart changes use the
[Web Locks API](https://www.w3.org/TR/web-locks/) to coordinate tabs on HTTPS
or localhost, with an IndexedDB transaction where Web Locks is unavailable.

To replay the cart flow in headless Chromium, set `CHROME_BIN` to your
Chrome or Chromium executable and `SCRATCH` to an existing private scratch
directory. Start the credential-free mock with isolated Worker state:

```sh
wrangler dev --ip 127.0.0.1 --port 8787 --persist-to "$SCRATCH/worker"
```

From another terminal, run:

```sh
node scripts/replay-cart-browser.mjs http://127.0.0.1:8787 "$CHROME_BIN" "$SCRATCH"
```

The replay creates a fresh browser profile in `SCRATCH`. It checks an empty
cart, the exact two-kit proposal, one confirmed cart line, and the saved
reply after reloading. The JSON result records the cart counts and SKU.
On cancellation, the replay closes its Chrome process before exiting. The
profile remains under the scratch directory for inspection.

For a retry check, launch `wrangler dev --var MOCK_FAIL_FIRST_ATTEMPT:true`.
Each in-scope search-and-answer turn fails once, then can be retried.
A new chat starts with fresh conversation history.

To host this credential-free version on Cloudflare, first build the pages with
your public origin as shown below, then run `wrangler deploy` from the
checkout. Wrangler deploys the Worker, assets, and Durable Object migrations
together.

## How a message is handled

1. The Worker checks request origin, size, and rate. Public mode opens chat
   without a challenge and applies daily limits to openings and paid turns.
2. The Worker refuses tasks such as counting, math problems, and coding.
   Simple greetings get a local reply. The live guide can also chat about
   everyday topics without searching the catalog. Only the shopper's
   confirmation changes the cart.
3. Before a paid chat turn the Worker reserves one turn from the daily
   budget. For a knowledge question it accepts up to four excerpts from
   AI Search or the local fixture.
4. The live storefront model writes a conversational reply and selects up to
   two supporting quotes. The Worker validates the selections, supplies
   approved links, and checks the draft against its cited excerpts in a
   separate model call. If the check fails, the Worker uses the verified
   source wording. Cart options come from known product SKUs.
5. Retrying uses the same turn ID. A completed turn returns the saved reply.

Details and acceptance checks are in the
[support harness guide](docs/support-harness.md). The
[storefront release contract](docs/support-harness.md#storefront-release-contract)
lists supported scenarios, acceptable outcomes, and release blockers.

<a id="reuse-it-as-a-chatbot-starter"></a>

## Deploy to Cloudflare

1. Set `env.live.name` to your Worker name and `env.live.vars.STOREFRONT_ORIGIN`
   to its public origin. Set the custom hostname in `env.live.routes` and
   set `STOREFRONT_REDIRECT_FROM` to the bare lowercase hostname of an older
   Worker URL you want to redirect. Keep `workers_dev` and
   `assets.run_worker_first` enabled for that redirect. Build the pages,
   canonical links, and sitemap for the new origin.

   ```sh
   STOREFRONT_ORIGIN=https://shop.example.com node scripts/build-storefront.mjs
   ```

2. Create a native website AI Search instance and set its name in the
   `SUPPORT_SEARCH` binding. Lantern Cove uses `lanterncove-website`.
   On a domain onboarded to your Cloudflare account, select
   `/sitemap.xml`, include the product and policy paths, and set the
   content selector to `.index-content`. Cloudflare crawls these pages
   automatically.
   [Cloudflare website data source](https://developers.cloudflare.com/ai-search/configuration/data-source/website/)
3. The live config defaults to DeepSeek V4.1 Flash (`deepseek-flash`).
   To use OpenAI, set `CHAT_PROVIDER=openai` and its exact Chat Completions
   model ID in `CHAT_MODEL`. Set the provider secret. The demo uses
   `CHAT_ACCESS_MODE=public` and `TURNSTILE_REQUIRED=false`.

   ```sh
   wrangler secret put DEEPSEEK_API_KEY --env live
   wrangler deploy --env live
   ```

4. Wait until AI Search has indexed the pages. Ask the guide about the Bank
   Bass Spinning Kit and sample shipping. Open the citations for both.
   Check that counting from 1 to 1000 is refused and that the cart changes
   only after confirmation.

For custom Markdown that lives outside the site, upload the files to a
separate upload-only instance and bind it as `CUSTOM_SEARCH`. Lantern Cove
uses `tackle-shop-expanded`. For a website-only deployment, remove the
example `CUSTOM_SEARCH` binding from `wrangler.jsonc`. Add each approved
filename, display title, and matching topic in [`worker/domain/store.mjs`](worker/domain/store.mjs).
Use a filename distinct from the website catalog keys. Approval applies to
the filename, so replacing the upload can change what public chat quotes.
Use material intended for public chat. The Worker searches both indexes for
matching topics and cites an off-site document by title. Website citations
still link to the original page. If custom search is unavailable, the
Worker can still answer from the website evidence.

To try it, upload the following as `cove-rinse-card.md` using the instance's
**Items** tab and wait for indexing to complete.

```md
# Cove Rinse Card

## Sample care note

The Cove Rinse Card says to wipe the rod grip with a soft cloth dampened with fresh water, then let it air-dry before putting it in its sleeve.
```

Ask “How much does standard shipping cost, and what does the Cove Rinse Card
say?” The answer can cite both the shipping page and the uploaded note.

The [bank](docs/buying-playbooks/bank-fishing.md),
[pier](docs/buying-playbooks/pier-fishing.md), and
[surf](docs/buying-playbooks/surf-fishing.md) playbooks are also ready to
upload using their original filenames. The buying profiles in
[`worker/domain/buying.mjs`](worker/domain/buying.mjs) approve those filenames
and match the shopper’s conditions to a playbook and a catalog product. The guide
asks for missing details and links the recommended product using the
website index. Try “I’m new to bank fishing. What gear should I get?” and
then “Pond bass around grass, budget $80.”

For a deployment without native website crawling, such as the original
`workers.dev` demo, an upload-only instance can also serve as a storefront
fallback. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` with AI Search
Edit and Run, and set `AI_SEARCH_INSTANCE` to that instance. The sync script
fetches the published pages and uploads Markdown from their structured
data. Use `--out <folder>` to review the files or `--upload` to refresh the
index. Remove retired items when their pages are removed.

For a Lantern Cove search rollback, populate a separate upload-only fallback
instance with the sync script or the archived website Markdown. Set the live
`SUPPORT_SEARCH` binding's `instance_name` to that fallback in `wrangler.jsonc`,
set `WEBSITE_SEARCH_FOLDER_FILTERS` to `false`, then run
`wrangler deploy --env live`. Ask about standard shipping and follow
up with “What about Alaska?” to confirm both answers cite `/shipping/`.

Lantern Cove enables `WEBSITE_SEARCH_FOLDER_FILTERS` for its native website
index. Enable it on another site after checking that a `folder` search
selects an approved canonical product URL on that index.

To restrict chat to testers, set `CHAT_ACCESS_MODE=code` and
`TURNSTILE_REQUIRED=false`, then set the `CHAT_ACCESS_CODE` Worker secret.
To prompt visitors for verification, configure `CHAT_ACCESS_MODE=turnstile`,
`TURNSTILE_REQUIRED=true`, `TURNSTILE_SITE_KEY`, `TURNSTILE_HOSTNAME`, and
the `TURNSTILE_SECRET_KEY` Worker secret.

For a local test against your account's index, copy
[the example](.dev.vars.example) to `.dev.vars.live` and set the provider
key and a local access code. Start the Worker in local code mode.

```sh
wrangler dev --env live --var CHAT_ACCESS_MODE:code --var TURNSTILE_REQUIRED:false
```

## Adapt it to another domain

- Keep `STOREFRONT=true` for storefront pages and set
  `LANTERN_COVE_ADVISOR=false` in the Worker environment for your own domain.
  This disables the sample fishing consultations, compound policy rules, and
  sample playbooks. To keep those consultations while changing the sample
  catalog, update the SKU references in
  [the buying profiles](worker/domain/buying.mjs).
- Replace `worker/domain/scope.mjs` with your assistant name, domain terms,
  follow-up terms, refusal and fallback text, and sample prompts.
- Update `worker/public/store/catalog.mjs` with your products, specifications,
  stock, and prices. Use the optional `types` array for shopping terms such
  as `line` and `mono` that should identify a product family independently
  of its name. Set `path` to a route such as `/products/desks/walnut/` for a
  custom product URL. The catalog supplies the leading and trailing slashes,
  and the `slug` still identifies the search document.
  Edit `worker/public/store/shop-pages.mjs` for shop
  information. Set the assistant’s cart aliases in `worker/domain/store.mjs`
  and update the policy question patterns, storefront template, and photos
  for your sample.
- Rebuild and publish the site. Recrawl or sync it into your AI Search
  instance and set its `instance_name` in `wrangler.jsonc`. The build removes
  retired generated pages under `/products/` and prunes their empty parent
  directories. Neighboring files are preserved.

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
The live Worker reserves a turn from a shared UTC-day budget before search or
generation. Lantern Cove allows 4,000 paid turns across the shop and 400 per
IP per day. The chat-opening limits are 500 overall and 24 per IP per day.
Both rate limiting and daily budgets group IPv6 addresses by /64. Daily
reservations are strict across locations. Each upstream attempt reserves one
turn, which can use up to two model calls. Live generation sends relevant chat
context and retrieved excerpts to the selected provider.

## Project feedback

Jared Chu maintains this project. Report bugs with the prompt, expected
result, and whether you used the hosted demo or ran the Worker locally.
[GitHub issues](https://github.com/jaredchu/ai-workflow-chatbot/issues)
