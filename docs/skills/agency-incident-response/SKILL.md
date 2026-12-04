---
name: agency-incident-response
description: Triage and document DrinksHarbour production incidents with timeline, impact, containment, recovery checks, and follow-up tasks.
---

# DrinksHarbour Incident response

Apply this workflow in the active session. Establish the symptom, start time, affected surface, environments, and tenant or customer impact. Preserve a timeline with timestamps and sources. Separate observations from hypotheses.

- Check recent changes and available monitoring to identify the affected dependency. Use authorized recovery actions and confirm impact before interventions that change production state.
- Check recovery against the affected customer or tenant workflow. For order, stock, and payment incidents, reconcile in-flight records and verify retry behavior before closing.
- Record the timeline, recovery evidence, confirmed causes, and follow-up owners. Draft external updates for verified facts and send them only when authorized.

Inspired by Incident Response Commander in the [Agency Agents roster](https://github.com/msitarzewski/agency-agents).
