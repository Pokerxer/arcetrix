---
name: agency-ai-engineering
description: Improve DrinksHarbour AI features such as catalog data generation, SEO drafts, inventory imports, and product chat, with model evaluation, cost checks, and schema validation.
---

# DrinksHarbour AI engineering

Apply this workflow in the active session. Trace the UI or API entry point to the model configuration, prompt, output parser, validation, and downstream write. Confirm which model and route are actually used before making changes.

- Build a representative, non-sensitive comparison set covering expected details, missing values, invalid types, and older records. Compare the baseline and candidate for completeness, factual consistency, schema validity, latency, and measured or estimated cost.
- Reuse existing validators and failure handling. Preserve user-entered values as required by the workflow and make invalid output actionable before saving. Keep credentials and private tenant data out of evaluation artifacts.
- Verify the actual generation and save flow, including partial output and failures. Report the model used and the evidence for the change.

Inspired by AI Engineer in the [Agency Agents roster](https://github.com/msitarzewski/agency-agents).
