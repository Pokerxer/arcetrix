# Catalogue AI uses Claude Haiku 5.5

The default Anthropic model in `server/config/catalogueAi.js` is
`claude-haiku-5-5`. Product and subproduct generation, import enrichment,
brand/category/subcategory autofill, category/subcategory generation from a
topic, and the corresponding SEO/taxonomy backfills use that default with
low effort. Classifier and import enrichment requests reserve extra output
tokens because the limit includes thinking.

Product research uses adaptive thinking with medium effort by default. Its
Haiku 4.5 override still sends budgeted thinking. Research retains the
existing web search tool, source validation and timeout.

Deploy the server code and check existing environment overrides.
`ANTHROPIC_FAST_MODEL` can override the product and subproduct text calls
and the taxonomy backfill, `ANTHROPIC_SMART_MODEL` can override topic-based
category and subcategory generation, and `ANTHROPIC_RESEARCH_MODEL` can
override product research. A value left over from an earlier deployment
takes precedence over the new default. `ANTHROPIC_RESEARCH_EFFORT` still
controls the research effort for models that support it.

Local research/import tests verify the new request and source parsing with
a stub Anthropic client. The live research probe could not connect to
Anthropic from the workspace.

Verification: 48 focused tests passed. The full suite reported 4,657 passed,
282 failed and 286 skipped. Failures included the sandbox's loopback listener
restriction, the required local MongoDB replica-set fixture, and the existing
WhatsApp pay-verify route-guard assertion. Production was not deployed.

## Scan & Match

The shared scanner used by Sales and Purchases also uses the catalogue
Haiku 5.5 options for photo and text extraction. The Anthropic requests
omit temperature. The output cap is 4,096 tokens for adaptive thinking
and the existing maximum of 30 rows. Catalogue matching and result
projection are unchanged.

All seven focused scan tests passed. The live text probe failed to
connect to Anthropic from the workspace.

The post-scan server suite reported 4,659 passed, 282 failed and 286 skipped.
The failure names matched the pre-scan run exactly.

## Product AI detail quality

Full Product draft generation and the combined and full-description
actions use medium effort and larger response budgets. The draft prompt
asks for specific paragraph-length listing copy, source-backed tasting
details and appropriate serving guidance. Standalone description actions
research the exact product when there is no cached brief. They resolve a
selected brand ID to its name and return an error on incomplete copy.

Research drops facts returned without search sources and does not cache
truncated replies. Existing research environment overrides still apply.
The focused generation, research and scanner run passed all 56 tests.
The live test could not connect to Anthropic from the workspace.

### Product SEO

The combined and individual Product SEO endpoints use one set of instructions
at medium effort. The description uses verified product research and the form
context. AI titles reserve the storefront's DrinksHarbour suffix, and snippets
may be shorter when product details are limited. Removed the randomized padding
and demo metadata fallbacks. The SEO tab fills title, H1, description and keywords
with one request. Full product drafts include the same fields and the form keeps
existing metadata when a draft omits it.

### Individual Product generation

Individual descriptions, tasting, tags, serving suggestions, pricing and
taxonomy generation use medium effort. Tasting fields require the named
producer note; pairing and serving suggestions use the known drink style.
The research brief now supports documented serving size/count, cask finish
and dietary flags. The Product form preserves missing values, keeps generated
lists in their schema shape, and treats 0% ABV as a valid sourced result.
Pricing suggestions are shown and applied only in the selected currency.
No demo prices are returned on provider failure.

### Main Product generation

Create-page Fill All and the saved-product header Generate apply the same
draft field map. The form applies usable values only and merges each
documented dietary/nutrition field and each available specification.
A failed quota fallback does not touch the form. The create flow can resolve
suggested category/subcategory IDs and retains its selected brand as research
context. The saved-product flow keeps record identity and can link an active
catalogue brand when research identifies one. Pricing remains an estimate
from its separate action.

A cleared Servings Per Container input becomes `NaN` in React Hook Form.
Product validation maps that value to `null` so saving clears the stored
count. Typed and generated counts are preserved. Nine focused admin tests passed.

### Saving a generated draft

The Product model supplies the allowed flavor profile and standard-size values
for generation and save validation. Save normalizes older AI aliases. Generated
tag names obtain a valid unique slug, and existing tag and flavor IDs are kept
as references. Optional blank beverage and nutrition numbers clear through the
form schema. A rejected form submission reports the first invalid field.

Product SEO generation shares a single copy policy across the main draft and SEO
buttons. Use the exact expression in the title and H1. A natural buying phrase
can go in the title when it fits the 45-character base. Keep the snippet
product-specific and grounded, with a shopping cue for the DrinksHarbour
beverage catalogue when it reads naturally. Keep stock, prices and delivery
claims out of generated product metadata.
