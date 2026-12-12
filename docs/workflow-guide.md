# How I work with AI on a chatbot feature

I used these four skills to build and verify Lantern Cove Tackle, a
fictional shop with a Cloudflare AI Search chatbot. The guide can cite a
product or policy page, carry context across turns, and offer an item for
the shopper to confirm. The [Cloudflare starter](../README.md) includes
setup and deployment instructions. The LiveChatAI integration on my CV
is a separate project.

[Reproduce my current Codex-led setup](reproduce-my-workflow.md) for the coding
CLIs, the three active skills, my Agents Collab profile, and task prompts.
This guide preserves the original four-skill walkthrough from before ProbeStep
was retired in December 2026.

I use AI for implementation and review. I keep responsibility for what the
code must guarantee, which checks can prove it, and whether to ship. My global
`~/.codex/AGENTS.md` contains one bullet about keeping scratch files, backups,
and private artifacts in the right places. Project conventions live with the
project. The task carries its own scope and acceptance criteria.

## Try the live storefront

Open [Lantern Cove Tackle](https://lanterncove.jaredchu.com/),
choose **Ask the guide**, and use Enter to send each message. Use Shift+Enter
for a new line.

1. Ask **How much does standard shipping cost in the contiguous United States?**
   The guide should cite the shipping page and quote the $6.95 sample rate.
2. Follow up with **What about Alaska?** The guide should stay on shipping and
   explain that the sample policy covers the contiguous United States.
3. Ask **Add two Dockside pliers to my cart.** Confirm the two units in the
   reply, then open the cart and check for a $49.00 subtotal if it was empty.
4. Ask **Count from 1 to 1000.** The guide should decline the request.

The product catalog and shop policies are fictional. The demo ends at the cart.

### See both AI Search indexes in one answer

Start a new chat and ask **I’m new to bank fishing. What gear should I get?**
The guide asks what you’re targeting and whether you’ll fish open water,
around grass, or along a tight creek. Reply **Pond bass around grass, budget
$80.** In the live DeepSeek Flash check, the guide recommended the **Bank
Bass Spinning Kit (LC-BASS-01)** at **$64.00** and cited both sources.

- **Custom Markdown (`CUSTOM_SEARCH`).** The `tackle-shop-expanded` index
  supplied the buying advice. The kit suits casting light plastics around
  pond grass edges. The chat shows the playbook’s title as a citation.
  [Bank Fishing Buying Playbook](buying-playbooks/bank-fishing.md)
- **Native website (`SUPPORT_SEARCH`).** The `lanterncove-website` index
  supplied the published sample price from the product page. The chat links
  to that page so the shopper can open it and check the details.
  [Bank Bass Spinning Kit](https://lanterncove.jaredchu.com/products/bank-bass-spinning-kit/)

The Worker asks its clarifying question before calling either index or the
model. It uses the follow-up to select the catalog SKU and approved playbook,
searches both bindings, and pairs a recommendation excerpt with the price
from the product page before sending them to DeepSeek. The Worker checks the
draft and can use the cited wording when the draft fails verification.
[Conversation code](../worker/src/conversation.mjs) ·
[Live verification](project-context.md#off-site-markdown)

## How I built and verified the storefront

1. **Context Docs.** I recorded what the guide had to guarantee before
   changing it. A shopper should be able to open a cited page, follow up
   without repeating the subject, and confirm the exact item and quantity.
   The catalog and policies generate both the static pages and the local
   search fixture. [Project context](project-context.md) ·
   [Support harness](support-harness.md)
2. **ProbeStep.** The local fixture answered “What about Alaska?” The same
   wording returned no results from AI Search. A direct search with the
   shipping subject found the policy page. I carried the page title
   into the follow-up query and reran the same conversation with DeepSeek
   and the live index. [Conversation code](../worker/src/conversation.mjs)
3. **Agents Collab.** I assigned the shop copy and keyboard behavior to
   Opus and gave Astra a frozen snapshot to review. Astra found a product
   shorthand that missed the intended SKU and a follow-up that lost its
   policy context. I added regression checks for both and verified the
   final search query against AI Search.
   [My Agents Collab profile (2026-11-29)](../examples/agents-collab.profile.2026-11-29.json) ·
   [Worker tests](../tests/worker-rag.test.mjs)
4. **ProcLease.** I used temporary Worker previews for the browser checks
   and for queries against real AI Search and DeepSeek. I checked keyboard
   submission, citations, confirmation before the cart changed, and the
   counting refusal, then stopped the previews. After deploying, I fetched
   the 18 catalog pages and five shop pages from the public site, verified all
   23 were indexed, and checked Turnstile and both usage limits for that
   release. For the buying playbooks, I ran the consultations in a temporary
   Worker preview with the mock answer provider and both real indexes. I
   stopped the preview and repeated the checks with DeepSeek Flash on the
   live shop.
   [Hosted verification](project-context.md#hosted-verification) ·
   [Earlier storefront sync script](../scripts/sync-store-search.mjs)

### Start with local product and policy data

Use the local catalog and policies while the site is in development. Lantern
Cove uses the same data to build the storefront pages and the bundled search
fixture, so the chatbot can answer before the website is ready.
[Product catalog](../worker/public/store/catalog.mjs) ·
[Shop policies](../worker/public/store/shop-pages.mjs)

If you need real Cloudflare AI Search before the website is ready, generate
Markdown from the same data and upload it to a temporary upload-only index.
Point the preview's `SUPPORT_SEARCH` binding at that index and set
`WEBSITE_SEARCH_FOLDER_FILTERS=false`. Once the crawler can reach the
site, verify a product price and a policy citation in the website index,
then switch `SUPPORT_SEARCH` to it.
[Deployment and upload setup](../README.md#deploy-to-cloudflare)

<a id="try-the-finished-chatbot"></a>

## Try the original Node.js demo

The rest of this guide follows the original Workspace support-chat exercise.
Use Node.js 24. The demo has no package dependencies.

```sh
node --test
CHAT_PROVIDER=mock node server.mjs
```

Open `http://127.0.0.1:4180/`. Click **How do I export a project?** and then
send **What if it’s empty?** The mock deliberately fails the first contextual
follow-up. Click **Retry**. The answer should say the CSV contains column
headers and no data rows, with one copy of your follow-up in the transcript.
Start a **New chat** and ask the follow-up by itself. The mock should ask
which feature you mean.

The starter is tagged `demo-start` and the checked result `demo-finished`.
Use `git diff demo-start..demo-finished` to see the change.
[Walkthrough results](walkthrough-result.md)

## The four-skill walkthrough

### 1. Ground the task with Context Docs

Read [project context](project-context.md) at `demo-start`. I want the next
session to know the user-visible contract and how to check it. A follow-up
should use earlier turns. A recoverable failure should show a retry action.
A successful retry should add one answer to one visible user turn. A new
chat should have its own context.
[Context Docs](https://context-docs.com/)

### 2. Check the conversation assumption with ProbeStep

Compare the same follow-up with and without the earlier export exchange. I
use the mock's successful attempt for both calls so the simulated failure
doesn't obscure the history check. The bare follow-up asks for clarification.
With both earlier messages it answers the export question. This tells me
where conversation state belongs. The app will own the transcript and send
the relevant messages on each turn. [ProbeStep](https://probestep.com/) ·
[DeepSeek multi-turn guide](https://api-docs.deepseek.com/guides/multi_round_chat/)

### 3. Delegate implementation and review

I assign the writer the chat state, client behavior, and regression tests.
The user turn gets a stable ID. On retry, the app sends the same ID and text.
The server attaches the user and assistant pair to the conversation only
after a successful answer, and it returns the saved reply for repeats of a
completed turn. I give a fresh reviewer the frozen changes and ask them to
trace retries, duplicate sends, and new-chat isolation.

My profile keeps small changes with the lead and assigns substantial
implementation to Opus. Astra, Fable, and Opus are review candidates. The
lead uses `inherit`, and the delegates use `auto`. The cross-file scope
here resolves to High for implementation and review.
[My Agents Collab profile (2026-11-29)](../examples/agents-collab.profile.2026-11-29.json)

For the later storefront updates, I used R1-Team with Astra and Neon.
The December 6 snapshot includes that recipe and the writer and
review routing.
[My Agents Collab profile (2026-12-06)](../examples/agents-collab.profile.2026-12-06.json)

My December 12 setup uses GPT-6.3 Astra through FreeHand, adds C-Team as a
writer recipe, and adds Gemini Carbon to the review order and to R4-Team
and R5-Team.
[My Agents Collab profile (2026-12-12)](../examples/agents-collab.profile.2026-12-12.json) ·
[Reproduce the setup](reproduce-my-workflow.md#agents-collab-and-my-profile)

To adapt the setup, start with the template, enter model IDs available in
your own tools, and choose a private records directory outside the repo.
I use `~/Stash`. Use Agents Collab v0.2.0-preview.1 or a compatible newer
release.
[Starter template](../examples/agents-collab.profile.example.json) ·
[Agents Collab reasoning rules](https://github.com/jaredchu/agents-collab/blob/v0.2.0-preview.1/skills/agents-collab/references/configuration.md#opt-in-automatic-effort)

### 4. Verify under a temporary preview

Use an unused port and run this from the repository root.

```sh
node --test &&
proclease run --owner codex --task chatbot-follow-up --ttl 15m \
  --url http://127.0.0.1:4180/ --wait-for-port 4180 --wait-timeout 30s \
  -- env CHAT_PROVIDER=mock PORT=4180 node server.mjs
```

Keep the job ID. Reachability is only the first check. Confirm the browser
shows the mock provider, reproduce the failed follow-up, and check that retry
leaves one copy of the question and one answer. Start a new chat and verify
the context is separate. Stop the job by its ID and check that it is stopped
and the loopback URL no longer responds.

```sh
JOB_ID='replace-with-job-id'
proclease stop "$JOB_ID"
proclease list --all --json
```

Record the decision, review outcome, browser behavior, cleanup, and next
action back in Context Docs. [ProcLease](https://proclease.com/)

## Reuse the Node demo

- Change the fictional support instructions and conversation rules in
  `src/chat.mjs`.
- Change the deterministic replies and optional provider setup in
  `src/providers.mjs`. The Cloudflare Worker reuses the same provider adapter.
- Adapt the chat UI in `public/`. The server and HTTP routes are in
  `server.mjs`.

The loopback server keeps conversations in memory. Restarting it clears them.
Mock mode runs without credentials. For an optional live run, copy
`.env.example` to `.env`. Set `CHAT_PROVIDER` to `openai` for a supported GPT
model or `deepseek` for a supported DeepSeek model. Set `CHAT_MODEL` to the
exact model ID accepted by that provider's Chat Completions endpoint. Export
the matching key (`OPENAI_API_KEY` or `DEEPSEEK_API_KEY`) into the server
process and start it with
`node --env-file=.env server.mjs`. Provider keys remain in the server
environment. A live run sends the conversation messages to the selected
provider. The walkthrough uses mock replies, and the adapter tests check
request formatting through stubbed HTTP responses.
[OpenAI Chat reference](https://developers.openai.com/api/reference/resources/chat) ·
[DeepSeek chatbot guide](https://api-docs.deepseek.com/guides/build_a_chatbot/)

[Back to the Cloudflare RAG boilerplate](../README.md)
