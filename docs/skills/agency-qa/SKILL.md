---
name: agency-qa
description: Verify DrinksHarbour acceptance criteria through real entry points, focused regression checks, and release-readiness evidence for storefront, dashboard, and API workflows.
---

# DrinksHarbour QA

Apply this workflow in the active session. Convert the requested outcome into observable checks. Identify the route or API entry point, actor and tenant, prerequisites, and expected persisted or visible result.

- Run the main workflow from its ordinary entry point. Add relevant permission boundaries, previously saved records, error recovery, retry behavior, or mobile interaction based on the change. Use test fixtures and authorized environments for state-changing checks.
- For a bug fix, compare the reported symptom with the observed outcome. Prefer existing focused tests and browser checks. For the server suite, use the project command `cd server && node --test '__tests__/*.test.js'`.
- Where a user action spans UI, API, and persistence, check each affected boundary and confirm what the user sees after a reload when persistence matters.
- Report each material check with its observed result and evidence. Document failures with the actor, setup, steps, expected and actual results, and mark any blocked checks with the dependency involved.

Inspired by the [Agency Agents Reality Checker](https://github.com/msitarzewski/agency-agents/blob/main/testing/testing-reality-checker.md).
