# Preserve buying citations with the upload-only storefront fallback

**Status** Deployed and verified · **Raised by** Astra

## Original behavior

The documented upload-only fallback exports a sentence such as “Bank Bass
Spinning Kit costs $64.00.” The buying quote pair accepts a bare price such
as `$64.00`. A local check confirmed that the sentence format fails the
pair, so the Worker can discard the approved playbook despite retrieving it
and the product. The current buying test uses the bare native-style price.
[Storefront exporter](../../scripts/sync-store-search.mjs) ·
[Quote pairing](../../worker/src/answer.mjs) ·
[Fallback setup](../../README.md#deploy-to-cloudflare)

## Done when

- An actual upload-exported product excerpt and a native website price
  excerpt each pair with the same approved playbook. Both responses cite the
  expected product page and playbook with the correct name, SKU, and price.
- Prices from a different product or unrelated excerpt cannot complete the
  pair. If the intended price is unavailable, the current verified-evidence
  fallback stays useful.

## Local verification

Buying advice now accepts both the native price line and the exported
product-name price sentence. It checks every retained excerpt for the same
approved product and requires a single catalog-matching price. Advice must
identify that product by name and SKU. Incomplete model drafts use the
verified pair. When pairing fails, the guide can still cite product facts
without repeating a price it could not verify.

All 127 tests passed, including native and upload-only consultations for
bank, pier, and surf fishing, stale and conflicting prices, and an incomplete
model draft. Opus found a missed conflict when a price sentence shared a
line with a description. The final tests cover both the corrected conflict
and a valid price in that format. Re-exporting the pinned storefront produced
41 byte-identical Markdown files. The Cloudflare deployment dry run passed.
[Buying regression tests](../../tests/buying-playbooks.test.mjs)

## Deployment verification

On 2026-11-29, [source `5bf3225`](https://github.com/jaredchu/ai-workflow-chatbot/commit/5bf32257d5a3467e42089e364b82532194c02fd9)
deployed as Worker version `c2f1b30a-92d2-42c3-a7a7-ee583c483b20` at 100% of
production traffic. The public Worker kept the native website index,
website folder filters, and DeepSeek.

- **Native website index.** The public bank consultation answered with
  Bank Bass Spinning Kit, SKU `LC-BASS-01`, and the standalone $64.00
  price. It cited the bank playbook and linked the product page. The daily
  opening limit was active, so the check used an existing test chat.
- **Upload-only index.** A temporary loopback Worker used the mock
  provider and real Cloudflare AI Search bindings for the existing
  upload-only storefront and custom playbooks. With website folder filters
  disabled, the bank and pier consultations quoted the named $64.00 and
  $119.00 price sentences and cited each product and its playbook.

The product citation URLs returned HTTP 200 and the cart offers carried
the expected SKUs. The temporary Worker was stopped after verification.
