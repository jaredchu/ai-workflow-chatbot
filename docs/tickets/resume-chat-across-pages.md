# Resume chat across storefront pages and open internal links in the same tab

**Status** Open · **Requested by** Project owner

## Current behavior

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

## Next action

Choose a tab-scoped resume mechanism. Treat the conversation ID as a bearer
credential, keep it out of URLs and logs, and test the navigation and expiry
flow in a temporary browser preview.
[Current privacy page source](../../worker/public/store/shop-pages.mjs)
