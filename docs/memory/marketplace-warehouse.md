# Marketplace warehouse selection

Tenants can select active, owned locations in Settings → Warehouses → General. The authoritative setting is the ordered `Tenant.warehouseSettings.marketplaceWarehouses` list. Records created with the original single location retain it until saved with the new picker. An empty list restores existing stock behaviour.

The marketplace combines sellable stock for each SubProduct and retail Size across the selected active locations. Reserved stock and ineligible batches are excluded. If one warehouse becomes unavailable, the other selected active warehouses can still sell.

Marketplace checkout validates and reserves each line at the same active warehouse. It uses the explicit default in Settings. In Automatic mode, an active location marked default takes precedence over the first active selected marketplace warehouse ordered by warehouse ID. An unavailable explicit choice blocks standard checkout until it is replaced or switched to Automatic. New explicit choices must be active and belong to the tenant. Existing orders keep their warehouse snapshots and the separate storefront integration uses its channel warehouse. See [the implementation handoff](../superpowers/specs/RESUME-marketplace-warehouse.md) for verification.

Cart validation uses selected marketplace stock. The checkout page requests default-warehouse validation immediately before payment and uses its own result to show checkout quantity limits or warehouse unavailability.

## Untracked slack and checkout default fallback (2026-11-14)

Manually stocked units (adjustments/receipts/imports) may have no WarehouseBatch rows. Marketplace reservation creates a hold with empty batch allocations for that unbatched stock. SKUs with batch rows stay capped by eligible, unexpired, non-quarantined quantities.
