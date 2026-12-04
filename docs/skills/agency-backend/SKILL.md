---
name: agency-backend
description: Implement or review DrinksHarbour Express and MongoDB changes involving tenant-scoped APIs, inventory, pricing, order and payment state, schemas, or data compatibility.
---

# DrinksHarbour backend

Apply this workflow in the active session. Trace the normal entry point through middleware, controller, service, and model. Identify authority for tenant identity, stock, price, and payment state before changing inputs or queries.

- Use the project's tenant-context helper for authenticated tenant scope. Check scope on reads and writes, including related records. Preserve role gating and public projections. Keep central Products distinct from tenant-owned SubProducts.
- Use existing order, pricing, and inventory services where possible. Preserve historical snapshots and support records created before the change. Derive amounts and tenant identity from authoritative server data.
- Check partial failure, retries, and concurrency for multi-step writes. Reuse transaction and idempotency patterns where appropriate. Review query filters and indexes when changing access patterns.
- Run focused tests through the normal entry point. For tenant-scoped changes, verify permitted access and rejection across tenants. For state transitions, verify normal processing and duplicate attempts where relevant. Summarize compatibility and migration implications if present.

Inspired by the [Agency Agents Backend Architect](https://github.com/msitarzewski/agency-agents/blob/main/engineering/engineering-backend-architect.md).
