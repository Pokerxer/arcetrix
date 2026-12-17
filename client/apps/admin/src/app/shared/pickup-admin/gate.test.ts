import { describe, expect, test } from 'vitest';
import { isPickupAdminRole, isPickupUiEnabled, validateReason } from './gate';

describe('gate', () => {
  test('flag is off unless exactly "true"', () => {
    expect(isPickupUiEnabled(undefined)).toBe(false);
    expect(isPickupUiEnabled('')).toBe(false);
    expect(isPickupUiEnabled('TRUE')).toBe(false);
    expect(isPickupUiEnabled('1')).toBe(false);
    expect(isPickupUiEnabled('true')).toBe(true);
  });
  test('only platform roles', () => {
    expect(isPickupAdminRole('super_admin')).toBe(true);
    expect(isPickupAdminRole('admin')).toBe(true);
    for (const role of ['tenant_owner', 'tenant_admin', 'staff', 'viewer', '', null, undefined]) expect(isPickupAdminRole(role)).toBe(false);
  });
  test('reason is required and capped at 500', () => {
    expect(validateReason('')).toMatch(/Enter a reason/);
    expect(validateReason('   ')).toMatch(/Enter a reason/);
    expect(validateReason('pilot')).toBeNull();
    expect(validateReason('x'.repeat(500))).toBeNull();
    expect(validateReason('x'.repeat(501))).toMatch(/500/);
  });
});
