# Tenant label and product rename contract

Date: 2026-11-21.

- `Product.name` is the canonical public name. Tenant list/detail surfaces use
  `SubProduct.tenantLabel?.trim() || Product.name`.
- `SubProduct.tenantLabel` belongs to the tenant; platform review never edits it.
  Explicit null and blank input clear the override and follow future canonical
  renames. An absent update field preserves the current override.
- Creation automatically captures the typed name. Label editing is available
  after creation, on the existing-listing editor.
- `Product.submittedName` preserves submission provenance and is read-only.
- `Product.nameAliases` is automatic append-only rename history, with the
  documented rename-back exception: remove an alias equal to the current name.
  It deduplicates without case sensitivity. No alias-management UI is provided.
- Catalogue linking tries an exact current-name match before scoped alias or
  submitted-name fallback. Both lookups use the same tenant visibility scope.
- Include `tenantLabel` in private lightweight list projections. Preserve
  `submittedName` through the pending-product Zod response parser and mapping.
- The active editor imports `TenantListingLabel` from `tenant-overrides.tsx`;
  that legacy panel itself is not rendered by the current form.

Resume, verification evidence, commit list, and the exact uncommitted inventory:
`docs/superpowers/specs/RESUME-2026-11-17-subproduct-tenant-label.md`.
