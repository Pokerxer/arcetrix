---
name: agency-security
description: Review DrinksHarbour code and architecture defensively for tenant isolation, identity, role permissions, sensitive data, payment integrity, and secure defaults.
---

# DrinksHarbour Defensive security

Apply this workflow in the active session. Map the change's assets, trusted identities, data flows, and authorization boundaries. Trace the entry point through middleware, queries, writes, and response serialization.

- Check JWT tenant authority, role enforcement, public field projections, protection of tokens and personal data, webhook authenticity, and retry-safe money or inventory changes where relevant. Inspect configuration without exposing secrets.
- Use static review and ordinary application permission checks with fixtures to confirm expected access and denials. Keep the workflow focused on prevention, remediation, and defensive verification.
- Report affected files, impact, evidence, and a concrete fix. Verify the corrected access or state behavior through ordinary application interfaces.

Inspired by the [Agency Agents Security Architect and Application Security Engineer](https://github.com/msitarzewski/agency-agents/blob/main/README.md).
