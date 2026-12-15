import { describe, expect, test } from 'vitest';
import { buildAuditQuery, buildReconciliationQuery, buildVariantQuery, pickupPaths, pickupRoutes, validateDateRange } from './query';

describe('paths', () => {
  test('encode ids and variant keys', () => {
    expect(pickupPaths.tenant('t1')).toBe('/admin/pickup/tenants/t1');
    expect(pickupPaths.pricingPreview('t1', 's/1', 'sp:sz:6')).toBe('/admin/pickup/tenants/t1/branches/s%2F1/variants/sp%3Asz%3A6/pricing/preview');
    expect(pickupPaths.enableBranch('t1', 's1')).toBe('/admin/pickup/tenants/t1/branches/s1/enable');
    expect(pickupPaths.disableBranch('t1', 's1')).toBe('/admin/pickup/tenants/t1/branches/s1/disable');
    expect(pickupPaths.verifyAddress('t1', 's1')).toBe('/admin/pickup/tenants/t1/branches/s1/verify-address');
    expect(pickupPaths.approval('t1', 's1', 'a:b:1')).toBe('/admin/pickup/tenants/t1/branches/s1/variants/a%3Ab%3A1/approval');
  });
  test('admin routes', () => {
    expect(pickupRoutes.tenant('t1')).toBe('/tenants/t1/pickup');
    expect(pickupRoutes.branchVariants('t1', 's1')).toBe('/tenants/t1/pickup/branches/s1');
    expect(pickupRoutes.audit('t1')).toBe('/tenants/t1/pickup/audit');
    expect(pickupRoutes.audit('t1', 's1')).toBe('/tenants/t1/pickup/audit?shopId=s1');
  });
});

describe('query builders', () => {
  test('variants omit defaults', () => {
    expect(buildVariantQuery({})).toBe('');
    expect(buildVariantQuery({ q: '  gin ', eligibility: 'all', page: 1 })).toBe('?q=gin');
    expect(buildVariantQuery({ eligibility: 'paused', page: 3, limit: 50 })).toBe('?eligibility=paused&page=3&limit=50');
  });
  test('audit defaults limit 50 and passes cursor', () => {
    expect(buildAuditQuery({})).toBe('?limit=50');
    expect(buildAuditQuery({ before: '2026-12-14T10:00:00.000Z', shopId: 's1', action: '' })).toBe('?limit=50&before=2026-12-14T10%3A00%3A00.000Z&shopId=s1');
  });
  test('reconciliation flags and filters', () => {
    expect(buildReconciliationQuery({ exceptionsOnly: false, status: '' })).toBe('');
    expect(buildReconciliationQuery({ q: 'DH-PU-00001', status: 'suspense', exceptionsOnly: true, from: '2026-12-01', to: '2026-12-14' })).toBe(
      '?q=DH-PU-00001&from=2026-12-01&to=2026-12-14&status=suspense&exceptionsOnly=true'
    );
  });
  test('date range validation', () => {
    expect(validateDateRange('2026-12-14', '2026-12-01')).toMatch(/start date/);
    expect(validateDateRange('2026-12-01', '2026-12-01')).toBeNull();
    expect(validateDateRange('', '2026-12-01')).toBeNull();
  });
});
