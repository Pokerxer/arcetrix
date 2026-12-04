---
name: agency-tracking
description: Design or verify DrinksHarbour analytics instrumentation and ad attribution across GA4, Google Ads, Meta, and checkout or signup flows.
---

# DrinksHarbour Conversion tracking

Apply this workflow in the active session. Map each event to its business definition, trigger, consent requirements, owner, destination, and expected parameters. Cover checkout, confirmed payments, and ERM signups where relevant.

- Use existing instrumentation and approved destinations. Keep personal data out of event payloads unless the destination and approved design permit its use. Confirm scope and consent behavior for storefronts and tenant subdomains.
- Verify normal and repeat flows with test data. Check event naming, transaction IDs, value, currency, attribution parameters, browser and server deduplication where applicable, and event receipt when the destination is accessible.
- Report what fired, what was received, what was duplicated, and what remained unverified. Keep test events from contaminating production reporting where possible.

Inspired by Tracking & Measurement Specialist in the [Agency Agents roster](https://github.com/msitarzewski/agency-agents).
