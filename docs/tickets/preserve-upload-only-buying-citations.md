# Preserve buying citations with the upload-only storefront fallback

**Status** Open · **Raised by** Astra

## Current behavior

The documented upload-only fallback exports a sentence such as “Bank Bass
Spinning Kit costs $64.00.” The buying quote pair accepts a bare price such
as `$64.00`. A local check confirmed that the sentence format fails the
pair, so the Worker can discard the approved playbook despite retrieving it
and the product. The current buying test uses the bare native-style price.
[Storefront exporter](../../scripts/sync-store-search.mjs) ·
[Quote pairing](../../worker/src/answer.mjs) ·
[Buying tests](../../tests/buying-playbooks.test.mjs) ·
[Fallback setup](../../README.md#deploy-to-cloudflare)

## Done when

- An actual upload-exported product excerpt and a native website price
  excerpt each pair with the same approved playbook. Both responses cite the
  expected product page and playbook with the correct name, SKU, and price.
- Prices from a different product or unrelated excerpt cannot complete the
  pair. If the intended price is unavailable, the current verified-evidence
  fallback stays useful.

## Next action

Add a fixture based on the exporter’s actual output, then support both
price formats in the verified quote pairing step.
