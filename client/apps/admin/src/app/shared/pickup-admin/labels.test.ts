import { describe, expect, test } from 'vitest';
import {
  approvalMeta,
  auditResultMeta,
  branchCheckLabel,
  orderChecks,
  shelfSourceLabel,
  auditActionLabel,
  branchStateMeta,
  eligibilityMeta,
  REASON_META,
  reasonMeta,
  reconFlagMeta,
  reservationStateMeta,
} from './labels';

describe('reason labels', () => {
  test('every contract reason code has a human label', () => {
    const codes = ['vendor_off', 'branch_off', 'not_approved', 'paused', 'shelf_unverified', 'above_shelf', 'margin_below_min', 'promotion_mismatch', 'insufficient_stock'];
    expect(Object.keys(REASON_META).sort()).toEqual([...codes].sort());
    for (const code of codes) expect(reasonMeta(code).label).not.toMatch(/_/);
  });
  test('uses the settled promotion_mismatch spelling', () => {
    expect(reasonMeta('promotion_mismatch').label).toBe('Promotion mismatch');
    expect(REASON_META).not.toHaveProperty('promo_mismatch');
  });
  test('unknown codes fall back to readable text', () => {
    expect(reasonMeta('new_reason_code').label).toBe('New reason code');
  });
});

describe('state metas', () => {
  test('branch state chips', () => {
    expect(branchStateMeta('off')).toEqual({ label: 'Off', tone: 'neutral' });
    expect(branchStateMeta('setup_needed').tone).toBe('warning');
    expect(branchStateMeta('on').tone).toBe('success');
    expect(branchStateMeta('weird').label).toBe('Status unavailable');
  });
  test('approval and eligibility stay separate truths', () => {
    expect(approvalMeta('approved').label).toBe('Approved');
    expect(eligibilityMeta({ approval: 'approved', eligible: true }).label).toBe('Eligible');
    expect(eligibilityMeta({ approval: 'approved', eligible: false }).label).toBe('Approved but ineligible');
    expect(eligibilityMeta({ approval: 'paused', eligible: true }).label).toBe('Paused');
    expect(eligibilityMeta({ approval: 'not_approved', eligible: true }).label).toBe('Not approved');
  });
  test('reconciliation flags and reservation states', () => {
    expect(reconFlagMeta(null)).toBeNull();
    expect(reconFlagMeta('fee_unknown')?.label).toBe('Fee unknown');
    expect(reconFlagMeta('out_of_balance')?.tone).toBe('danger');
    expect(reservationStateMeta('paid_uncollected').label).toBe('Paid, not collected');
    expect(reservationStateMeta('mystery').label).toBe('Mystery');
    expect(auditActionLabel('PICKUP_SOMETHING_NEW')).toBe('Something new');
  });
});

describe('backend-aligned labels', () => {
  test('audit action names from server/services/pickup/admin.js', () => {
    const names = ['PICKUP_CONFIG_UPDATE', 'PICKUP_VENDOR_ENABLE', 'PICKUP_VENDOR_DISABLE', 'PICKUP_BRANCH_UPDATE', 'PICKUP_BRANCH_ADDRESS_VERIFY', 'PICKUP_BRANCH_ENABLE', 'PICKUP_BRANCH_DISABLE', 'PICKUP_VARIANT_APPROVE', 'PICKUP_VARIANT_PAUSE', 'PICKUP_VARIANT_UNAPPROVE', 'PICKUP_PRICING_UPDATE', 'PICKUP_SHELF_UPDATE', 'PICKUP_ACCESS_DENIED'];
    const labels = names.map(auditActionLabel);
    expect(new Set(labels).size).toBe(names.length);
    expect(auditActionLabel('PICKUP_BRANCH_ADDRESS_VERIFY')).toBe('Pickup address verified');
    expect(auditActionLabel('PICKUP_ACCESS_DENIED')).toBe('Access denied');
  });
  test('failures are flagged, successes are not', () => {
    expect(auditResultMeta('success')).toBeNull();
    expect(auditResultMeta(undefined)).toBeNull();
    expect(auditResultMeta('failure')).toEqual({ label: 'Failed', tone: 'danger' });
  });
  test('check labels and server order', () => {
    const keys = ['vendor_enabled', 'pos_shop', 'warehouse', 'address_verified', 'hours', 'staff_access', 'payment_provider', 'eligible_variant'];
    for (const key of keys) expect(branchCheckLabel({ key, label: 'server' })).not.toBe('server');
    expect(branchCheckLabel({ key: 'new_check', label: 'From server' })).toBe('From server');
    const shuffled = [...keys].reverse().map((key) => ({ key }));
    expect(orderChecks([{ key: 'zzz' }, ...shuffled]).map((c) => c.key)).toEqual([...keys, 'zzz']);
  });
  test('shelf sources include pos_live', () => {
    expect(shelfSourceLabel('pos_live')).toBe('Live POS price');
    expect(shelfSourceLabel('field_check')).toMatch(/Field check/);
  });
});
