# Preserve buying citations with the upload-only storefront fallback

**Status** Implemented and verified locally · **Raised by** Astra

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

## Next action

Verify a native consultation after deployment and exercise the upload-only
configuration separately so the public site can keep its native index.
