# Design: Tenant Label + Rename Alias Chain for Tenant-Created Products

- **Date:** 2026-11-17
- **Status:** Approved (Approach A)
- **Scope:** Server models/services + tenant-dashboard surfaces in the admin app
- **Origin:** Platform admins rename tenant-submitted products during approval ("Henkessy" → "Hennessy VSOP 70cl"). Tenants lose track of their listings, and the rename silently breaks name-based catalogue matching.

## Problem

Current behaviour in the codebase:

1. `SubProduct` has **no name field** (`server/models/SubProduct.js`). Every listing displays the populated `Product.name` — so the name the tenant "knows" and the name the admin edits during approval are **the same string**.
2. When a tenant creates a listing with no matching product, `subproduct.service.js` creates a `tenant_private` Product (`status: 'pending'`, `owningTenant` set) and links the SubProduct to it. Future matching is by **exact case-insensitive name only** (`existingProductByName`, `server/services/subproduct.service.js` ~line 697).
3. When an admin renames (`product.service.js` `updateProduct` ~line 1406): the name is rewritten, the slug regenerates, embeddings are flagged — but **nothing records the previous name**, and the decision notification (`server/services/notification.service.js` `sendProductApprovedNotification`) shows only the **new** name.
4. `bulkUpdateProducts` (`product.service.js:2642`) applies raw `name` changes with **neither slug regeneration nor any rename handling** (pre-existing gap, folded into this design).

Consequences:

- **A. Tenant can't recognize the listing** — the name they typed silently changes.
- **B. Duplicate drift** — after a rename, the link-by-name guard can't match the old name, so the next tenant typing the old name creates a **second** pending Product for the same beverage (violates "single central catalogue, no duplicates ever").
- **C. No traceability** — admins never see "submitted as X, approved as Y".

## Decision (Approach A — as approved)

Keep `Product.name` as the **single canonical display name** (never add a divergent editable name to SubProduct). Add:

1. **`SubProduct.tenantLabel`** (nullable) — the tenant's own name for the listing, auto-filled at creation with the name they typed. Displayed in tenant dashboard/POS surfaces only. `null` = show `Product.name`.
2. **"Use platform name" switch** — the tenant can clear `tenantLabel` (set `null`) to follow the canonical name going forward, *including future admin renames*. The switch is a **clear, not a snapshot copy** — consistent with the codebase's nullable-override pattern (`sellingPriceMarkupOverridePct`: null inherits, value is explicit).
3. **`Product.submittedName`** — set once at tenant submission, never editable by admins. Shown in the review queue and decision notifications ("submitted as X").
4. **`Product.nameAliases[]`** — append-only chain of previous names, captured automatically on every rename (single update, bulk update, and approval when the final name differs from `submittedName`). Matched by the link-by-name guard so old names keep resolving to the same central Product.
5. **Rename-aware notifications** — approval/rejection messages say *"Your product 'Henkessy' was approved as 'Hennessy VSOP 70cl'"* when the names differ.

## Data model changes

### `server/models/SubProduct.js`

```js
// Tenant's own display label for this listing. null = use the canonical
// Product.name. Auto-filled at creation with the submitted product name so a
// platform-admin rename never erases the name the tenant knows. Tenant-
// editable only; admins never write it. Cleared by the tenant's
// "Use platform name" action — the tenant then follows future renames too.
tenantLabel: { type: String, trim: true, maxlength: 200, default: null },
```

No index for now (tenant-side filtering is client-side; revisit if server-side search needs it).

### `server/models/Product.js`

```js
// Exactly what the submitting tenant typed, captured at creation. Immutable
// to admin edits; shown in the review queue and used by decision
// notifications so a rename is always traceable to the tenant's submission.
submittedName: { type: String, trim: true, maxlength: 200 },

// Previous names, captured automatically on every admin rename and on
// approval when the final name differs from submittedName. Append-only;
// matched by the SubProduct link-by-name guard so renamed products keep
// deduplicating against the old names tenants still type.
nameAliases: [{ type: String, trim: true, maxlength: 200 }],
```

No new index required: the guard already runs an anchored case-insensitive regex scan for `name` today; aliases join the same query shape. (A collation-matched index is a future optimisation, not a requirement.)

### Alias helper — `server/utils/nameAliases.js` (new)

```js
captureNameAlias(product, previousName)
```

Rules (unit-tested):

- No-op when `previousName` is empty/whitespace or equals the product's **current** `name` case-insensitively.
- Case-insensitive dedupe against existing aliases.
- **Rename-back rule:** if the current `name` matches an existing alias case-insensitively, remove it (so an alias never equals the current name).
- Trims before storing; original casing preserved.

## Service changes

### `server/services/subproduct.service.js` — creation

- Product payload: `submittedName: newProductData.name.trim()` (create path only — the link-by-name path reuses an existing product and must not overwrite its provenance).
- SubProduct payload: `tenantLabel: newProductData.name.trim()`.

### `server/services/subproduct.service.js` — link-by-name guard (~line 697)

Two-step lookup, so an exact name match always wins deterministically over an alias match:

1. Current query (exact `name` regex + scope `$or`) — unchanged.
2. If step 1 misses, repeat the same scoped query against `$or: [{ nameAliases: nameRegex }, { submittedName: nameRegex }]`.

Scope conditions are identical in both steps (`approved` canonical, or the tenant's own `owningTenant`/`submittingTenant` rows) — a rename never widens tenant isolation.

### `server/services/product.service.js` — `updateProduct` rename branch (~line 1406)

Before the existing `product.name = name.trim()`:

- Capture `previousName = product.name`.
- After the name assignment and slug handling: `captureNameAlias(product, previousName)`.
- **Audit:** `logPrivilegedAction` lives at the controller layer (`product.controller.js` already imports it from `../utils/auditLog`). The `updateProduct` controller fetches the product's current `name` via `Product.findById(id).select('name').lean()` **before** calling the service (same pattern `approveProduct` uses for `beforeProduct`), then — when the returned product's `name` differs — logs `PRODUCT_RENAME` with `changes: { before: { name }, after: { name } }`.

### `server/services/product.service.js` — `bulkUpdateProducts` (~line 2642)

Inside the per-item loop, before applying keys: if `updateData.name` differs from `product.name`, run the same rename branch (capture alias + regenerate unique slug) instead of the raw `product.name = updateData.name` assignment.

### `server/services/product.service.js` — `approveProduct` (~line 2512)

Before `product.save()`: if `submittedName` exists and differs from `name` case-insensitively, `captureNameAlias(product, product.submittedName)`. Idempotent with the capture `updateProduct` already performed during review edits.

### `server/services/notification.service.js` — decision notifications (~lines 264, 299)

```js
const renamed = product.submittedName &&
  product.submittedName.trim().toLowerCase() !== product.name.trim().toLowerCase();
```

- Approved message: renamed
  ? `Your product "${product.submittedName}" was approved as "${product.name}" and is now visible on the marketplace.`
  : unchanged.
- Rejected message: same conditional (rename then reject is possible).
- `metadata` gains `submittedName` when renamed.

## API changes

None new. Two notes for the implementation plan:

- `PATCH /api/subproducts/:id` must accept `tenantLabel` through the `updateSubProduct` field whitelist — including an **explicit `null`** (the "Use platform name" action). Verify the whitelist doesn't drop nulls.
- `submittedName`/`nameAliases` flow through existing Product responses automatically; only expose them read-only.

## Frontend changes (admin app — tenant dashboard surfaces)

Display rule everywhere in tenant context:

```
displayLabel = tenantLabel?.trim() || product?.name
```

| # | Surface | Change |
|---|---|---|
| 1 | `sub-product-list/columns.tsx` name cell (~line 315) | Show `displayLabel`; when `tenantLabel` differs from the product name, render a muted secondary line `Platform name: {product.name}` + a **"Use platform name"** action → `PATCH tenantLabel: null` → refetch |
| 2 | `sub-product-list/components/ProductGridCard.tsx`, `ProductGridCardCompact.tsx` | Same display rule (primary label; platform name secondary when different) |
| 3 | `sub-product/product-details-summary.tsx`, `product-details.tsx` | Header shows `displayLabel` + platform-name note |
| 4 | `sub-product-list/filtering.ts` (~lines 278–574) | Search and sort match `tenantLabel` OR `product.name` |
| 5 | `sub-product-list/table.tsx` (~line 552) | CSV export uses `displayLabel` |
| 6 | `sub-product/create-edit/tenant-overrides.tsx` | New "Listing label (your name for this product)" field, placeholder = product name, with explanation + "Use platform name" reset |
| 7 | Review queue (pending-product review view, e.g. `product-review-form.tsx` header) | When `submittedName` differs from `name`, show *"Submitted as: {submittedName}"* |

**Unchanged surfaces:** marketplace (`apps/platform`) and public storefronts always render `Product.name` directly — no change there.

## Testing

Command: `cd server && node --test '__tests__/*.test.js'` (per AGENTS.md; `npm test` is broken).

New/extended tests in `server/__tests__/`:

1. `nameAliases` helper: add / case-insensitive dedupe / no-self / rename-back removes the matching alias / trims / ignores empty.
2. Tenant creation sets `tenantLabel` and `submittedName` from the typed name.
3. `updateProduct` rename: alias captured; rename-back removes the alias; slug regenerated (existing behaviour preserved); controller emits `PRODUCT_RENAME` audit entry with before/after names.
4. `bulkUpdateProducts` with a name change: alias captured + slug regenerated.
5. `approveProduct` with `submittedName ≠ name`: alias captured, idempotent with the review-edit capture.
6. Link-by-name after rename: creating a listing under the **old** name links to the renamed Product — no second Product created.
7. Link-by-name precedence: an exact current-name match wins over another product's alias match.
8. Decision notifications carry the rename ("submitted as X → approved as Y").
9. `updateSubProduct`: `tenantLabel` settable and clearable to explicit `null`; other tenants' SubProducts rejected (isolation intact).
10. Display-name resolution: `tenantLabel || product.name` (helper-level test for the rule used by the UI).

## Migration / backfill

None required. `tenantLabel` defaults to `null` → existing listings display `Product.name` (today's behaviour). Legacy products have no `submittedName`/`nameAliases`; alias capture begins at the next rename. Optional out-of-scope script: backfill `submittedName = name` for legacy tenant-submitted products (`submissionSource: 'tenant'` / `metadata.source: 'tenant_subproduct_form'`).

## Non-goals

- No per-tenant rename-history collection (Approach C rejected).
- No admin UI for editing aliases (append-only, automatic).
- No slug redirects (no external slug contracts on the pending→approved flow).
- No SKU changes — the server-generated SKU remains the tenant's stable internal identifier.

## Risks / notes

- **Alias ambiguity:** two approved canonical products cannot share a name (guarded in `createProduct`), but product B's *alias* could equal product A's current name. The two-step lookup resolves this deterministically: exact name wins, aliases only fill the gap.
- **Unbounded alias growth:** only from repeated renames; negligible. No cap in v1.
- `bulkUpdateProducts` slug non-regeneration is fixed as part of this change (it is the same rename path).
