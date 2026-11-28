# Resume chat across storefront pages and open internal links in the same tab

**Status** Deployed and verified · **Requested by** Project owner

## Original behavior

Opus and Astra found that the browser keeps the conversation ID and retry
state in module memory and the transcript in the page DOM. Loading another
store page loses that state. Internal citation links use `target="_blank"`,
and the next send from a freshly loaded page opens a new conversation. Each
new public conversation counts toward the daily opening budget.
[Browser chat](../../worker/public/app.mjs) ·
[Worker conversation endpoints](../../worker/src/index.mjs)

Opus also found that an expired or missing conversation clears the ID while
leaving the old transcript visible. The next send can silently start a fresh
conversation under the old transcript.

## Done when

- In one tab, opening a citation, navigating between home, product, policy,
  and cart pages, and reloading restore the same conversation and visible
  transcript. Resuming the conversation consumes no additional opening.
- Same-origin links in chat open in that tab. Links still resolve to the
  verified product or policy page after navigation.
- A pending retry uses its original turn ID. Restoring the transcript never
  repeats a confirmed cart action.
- Expiry and New chat have explicit UI states. A fresh chat begins without
  the previous transcript or pending action. Another shopper cannot obtain
  the transcript through a public link.
- The privacy page describes the chosen session storage, retention, and
  expiry behavior before deployment and indexing.

## Implementation and verification

The Worker owns the conversation. The browser retains a bounded display
copy and one pending message in `sessionStorage`. Citation URLs contain no
conversation ID. Historical and replayed cart offers are read-only.
[Browser session](../../worker/public/chat-session.mjs) ·
[Privacy page source](../../worker/public/store/shop-pages.mjs)

Temporary Chrome and Worker previews verified the storefront with the mock
provider and catalog fixture:

- The product citation opened in the same tab. The transcript survived
  navigation through home, product, shipping, and cart, plus reload and Back.
  The chat opened once, and a confirmed cart quantity remained unchanged.
- Reloading after a dropped reply waited for explicit Retry with the original
  turn ID. The Worker replayed the saved reply and the browser showed it once.
  In the access-code preview, re-entering the code also preserved the pending
  turn ID. The newly generated offer still had an Add button.
- A dropped first opening response showed Restart chat through reload.
  Restart restored the message as a draft. Only Send opened a new chat.
- With a 30-second Worker lifetime and a browser clock two days ahead, chat
  opened successfully and later expired. The Worker returned HTTP 404 for the
  old ID, and the browser cleared the old conversation and transcript and
  presented New chat. The preview served the updated privacy page.

All 70 Node tests passed.

## Production verification

On 2026-11-28, [source `59aae79`](https://github.com/jaredchu/ai-workflow-chatbot/commit/59aae791488c019d45703f8fae1b8bbea1fc9abb)
deployed as Worker version `d6f80060-d9ac-4d73-92f5-9cab8d7fb465` with 100%
of traffic. In Chrome on [Lantern Cove](https://lanterncove.jaredchu.com/),
the DeepSeek and AI Search chat kept one conversation across the home page,
product citation, shipping citation, reload, and cart page. After the
Alaska follow-up response was withheld, explicit Retry replayed the original
turn once. The restored cart offer was read-only, and the cart still held
one kit. The updated privacy page was live.
