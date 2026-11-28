# Route plain-language catalog questions to product search

**Status** Open · **Raised by** Opus and Astra

## Current behavior

Local checks confirmed that “Do you sell pliers?”, “Any storage options?”,
and “Tell me about the Silverwake set” classify as unrelated and miss direct
product matching. The fixed scope list omits common product and category
words, and direct matching expects a small set of question formats. The
live casual route cannot provide grounded shop facts.
[Scope vocabulary](../../worker/domain/scope.mjs) ·
[Product names and aliases](../../worker/domain/store.mjs)

## Done when

- Fresh conversations locate and cite the correct pages for plain-language
  questions about pliers, sleeves, organizers, and named product variants.
- Category questions reach retrieval. An ambiguous shorthand asks a useful
  clarifying question instead of producing a mismatched recommendation.
- New catalog entries can participate in discovery through their shared
  names, aliases, or categories. Genuine small talk and the counting, math,
  and coding refusals still follow their existing routes.

## Next action

Add table-driven scope and Worker tests using ordinary shopping language,
then derive the needed storefront signals from the shared catalog.
