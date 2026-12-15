import { describe, expect, test } from 'vitest';
import { branchAction, impactSentences, summarizeChecks, vendorImpact, vendorNotice, vendorTotals } from './branch-state';
import type { PickupBranch, TenantPickupOverview } from './types';

const check = (key: string, ok: boolean) => ({ key, ok, label: key, detail: '' });
const branch = (over: Partial<PickupBranch> = {}): PickupBranch => ({
  shopId: 's1', name: 'Wuse 2', warehouseId: 'w1', enabled: false, address: { line1: '14 Fictional Cl', city: 'Abuja', state: 'FCT' }, addressVerifiedAt: null, hours: [{ day: 1, open: '10:00', close: '19:00' }], instructions: 'z', windowMinutes: 120, state: 'off',
  checks: [check('address', true), check('hours', true)], counts: { approved: 3, eligible: 2 }, openOrders: { unpaid: 2, paid: 1 }, ...over,
});

describe('branch action', () => {
  test('enable disabled while any check fails, with count', () => {
    const action = branchAction(branch({ state: 'setup_needed', checks: [check('a', false), check('b', false), check('c', true)] }), true);
    expect(action).toEqual({ kind: 'enable', disabled: true, why: '2 blockers must be fixed before this branch can accept pickup reservations.' });
  });
  test('vendor must be on before enabling a branch', () => {
    expect(branchAction(branch(), false)).toMatchObject({ kind: 'enable', disabled: true });
    expect(branchAction(branch(), true)).toEqual({ kind: 'enable', disabled: false });
  });
  test('on branch offers disable', () => {
    expect(branchAction(branch({ state: 'on' }), true)).toEqual({ kind: 'disable' });
  });
  test('checklist summary', () => {
    expect(summarizeChecks([check('a', true), check('b', false)])).toMatchObject({ passed: 1, total: 2 });
  });
});

describe('vendor header + A5 impact', () => {
  const overview: TenantPickupOverview = {
    vendor: { enabled: true, enabledBranchCount: 0, branchCount: 2 },
    branches: [branch(), branch({ shopId: 's2', name: 'Garki', counts: { approved: 0, eligible: 0 }, openOrders: { unpaid: 0, paid: 0 } })],
  };
  test('totals and amber notice when no branch is on', () => {
    expect(vendorTotals(overview)).toEqual({ approved: 3, eligible: 2, unpaid: 2, paid: 1 });
    expect(vendorNotice(overview).tone).toBe('warning');
    expect(vendorNotice({ ...overview, vendor: { ...overview.vendor, enabled: false } }).text).toMatch(/does not enable any branch/);
  });
  test('impact lists only branches with open orders', () => {
    expect(vendorImpact(overview)).toEqual([{ label: 'Wuse 2', unpaid: 2, paid: 1 }]);
    expect(impactSentences({ unpaid: 1, paid: 0 })[0]).toMatch(/^1 unpaid reservation —/);
  });
});
