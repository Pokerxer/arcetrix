// Tenant-facing list surfaces use the tenant's own listing name (2026-12-19,
// RESUME-2026-11-17-subproduct-tenant-label "Search + every surface"): the
// custom filter rule "Name" must test the name the tenant sees, and a stale
// label (listing relinked to another product) falls back to the platform name.
import { expect, test } from 'vitest';
import { getRuleValue } from './components/CustomFilterModal';

const listing = (extra: Record<string, unknown> = {}) => ({
  sku: 'A',
  product: { _id: 'p1', name: 'Montecristo Rum' },
  ...extra,
});

test('custom filter "Name" rule reads the tenant label, else the platform name', () => {
  expect(getRuleValue(listing({ tenantLabel: 'Monty Dark', tenantLabelProduct: 'p1' }), 'name')).toBe('Monty Dark');
  expect(getRuleValue(listing({ tenantLabel: 'Monty Dark', tenantLabelProduct: 'old' }), 'name')).toBe('Montecristo Rum');
  expect(getRuleValue(listing(), 'name')).toBe('Montecristo Rum');
});
