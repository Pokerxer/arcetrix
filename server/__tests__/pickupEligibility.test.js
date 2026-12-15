'use strict';
// Eligibility engine + branch checks (pure, no DB). Every reason code.
const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateVariant, resolveShelf, REASONS, stockPacksFrom, posPriceMinorFor } = require('../services/pickup/eligibility');
const { computeBranchChecks, branchState } = require('../services/pickup/branchChecks');
const { isPaymentProviderConfigured } = require('../services/pickup/providerReadiness');

const N = (n) => n * 100;
const CONFIG = { minMarginMinor: N(1000), feeEstimateBps: 150, feeEstimateCapMinor: N(2000), shelfFreshDays: 7 };
const NOW = new Date('2026-12-14T12:00:00Z');
const DAY = 864e5;

const approved = (over = {}) => ({
  approval: 'approved',
  agreement: { model: 'commission_pct', ratePct: 7.5, vendorAcceptedAt: new Date(NOW - DAY), version: 1 },
  shelf: null,
  ...over,
});
const base = (over = {}) => ({
  vendorEnabled: true, branchOn: true, variant: approved(), posPriceMinor: N(20000),
  stockPacks: 10, config: CONFIG, now: NOW, ...over,
});

test('reason code list is exactly the contract list', () => {
  assert.deepEqual([...REASONS], ['vendor_off', 'branch_off', 'not_approved', 'paused', 'shelf_unverified',
    'above_shelf', 'margin_below_min', 'promotion_mismatch', 'insufficient_stock']);
});

test('default fixture is eligible (E1 numbers)', () => {
  const r = evaluateVariant(base());
  assert.equal(r.eligible, true);
  assert.deepEqual(r.reasons, []);
  assert.equal(r.pricing.vendorPayoutMinor, N(18500));
  assert.equal(r.shelf.source, 'pos_live');
});

test('fresh setup: nothing set → vendor_off (C1-02) and fail closed on everything else', () => {
  const r = evaluateVariant({ vendorEnabled: false, branchOn: false, variant: null, posPriceMinor: null, stockPacks: 0, config: CONFIG, now: NOW });
  assert.equal(r.eligible, false);
  assert.equal(r.reasons[0], 'vendor_off');
  assert.deepEqual(r.reasons, ['vendor_off', 'branch_off', 'not_approved', 'shelf_unverified', 'insufficient_stock']);
});

test('branch_off', () => assert.deepEqual(evaluateVariant(base({ branchOn: false })).reasons, ['branch_off']));
test('not_approved (no record, explicit, or approved without accepted terms)', () => {
  assert.deepEqual(evaluateVariant(base({ variant: null })).reasons, ['not_approved']);
  assert.deepEqual(evaluateVariant(base({ variant: approved({ approval: 'not_approved' }) })).reasons, ['not_approved']);
  const noAcceptance = approved({ agreement: { model: 'commission_pct', ratePct: 7.5, vendorAcceptedAt: null } });
  assert.deepEqual(evaluateVariant(base({ variant: noAcceptance })).reasons, ['not_approved']);
});
test('paused', () => assert.deepEqual(evaluateVariant(base({ variant: approved({ approval: 'paused' }) })).reasons, ['paused']));
test('shelf_unverified when no POS price and no manual record', () =>
  assert.deepEqual(evaluateVariant(base({ posPriceMinor: null })).reasons, ['shelf_unverified']));
test('above_shelf (trade payout above regular shelf)', () => {
  const v = approved({ agreement: { model: 'trade_markup', tradeMinor: N(18500), ratePct: 8, vendorAcceptedAt: NOW } });
  assert.ok(evaluateVariant(base({ variant: v, posPriceMinor: N(18000) })).reasons.includes('above_shelf'));
});
test('margin_below_min (E4)', () => {
  const v = approved({
    agreement: { model: 'trade_markup', tradeMinor: N(18500), ratePct: 8, vendorAcceptedAt: NOW },
    shelf: { priceMinor: N(20000), source: 'field_check', verifiedAt: new Date(NOW - DAY), promoMinor: N(19000), promoEndsAt: new Date(+NOW + DAY) },
  });
  assert.deepEqual(evaluateVariant(base({ variant: v })).reasons, ['margin_below_min']);
});
test('promotion_mismatch (only the active promo breaks the trade payout)', () => {
  const v = approved({
    agreement: { model: 'trade_markup', tradeMinor: N(18500), ratePct: 8, vendorAcceptedAt: NOW },
    shelf: { priceMinor: N(20000), source: 'field_check', verifiedAt: new Date(NOW - DAY), promoMinor: N(18000), promoEndsAt: new Date(+NOW + DAY) },
  });
  const r = evaluateVariant(base({ variant: v }));
  assert.ok(r.reasons.includes('promotion_mismatch'));
  assert.ok(!r.reasons.includes('above_shelf'));
});
test('insufficient_stock (C3-04) and packs counted from units', () => {
  assert.deepEqual(evaluateVariant(base({ stockPacks: 0 })).reasons, ['insufficient_stock']);
  assert.equal(stockPacksFrom(11, 6), 1);
  assert.deepEqual(evaluateVariant(base({ stockPacks: 2, quantity: 3 })).reasons, ['insufficient_stock']);
});

test('ignoreGates skips vendor/branch only', () => {
  const r = evaluateVariant(base({ vendorEnabled: false, branchOn: false, ignoreGates: true }));
  assert.equal(r.eligible, true);
});

test('shelf: manual record expires after shelfFreshDays and at promo end', () => {
  const fresh = { priceMinor: N(20000), source: 'field_check', verifiedAt: new Date(NOW - 6 * DAY) };
  assert.equal(resolveShelf({ manual: fresh, config: CONFIG, now: NOW }).verified, true);
  const stale = { ...fresh, verifiedAt: new Date(NOW - 7 * DAY) };
  assert.equal(resolveShelf({ manual: stale, config: CONFIG, now: NOW }).verified, false);
  const promoEnded = { ...fresh, promoMinor: N(19000), promoEndsAt: new Date(NOW - 1000) };
  assert.equal(resolveShelf({ manual: promoEnded, config: CONFIG, now: NOW }).verified, false);
});

test('shelf: vendor_list never verifies on its own; POS conflict → unverified; promo applies over POS', () => {
  const vendorList = { priceMinor: N(20000), source: 'vendor_list', verifiedAt: new Date(NOW - DAY) };
  assert.equal(resolveShelf({ manual: vendorList, config: CONFIG, now: NOW }).verified, false);
  const conflict = { priceMinor: N(21000), source: 'field_check', verifiedAt: new Date(NOW - DAY) };
  const c = resolveShelf({ posPriceMinor: N(20000), manual: conflict, config: CONFIG, now: NOW });
  assert.equal(c.verified, false);
  assert.equal(c.conflict, true);
  const promo = { priceMinor: N(20000), source: 'pos_record', verifiedAt: new Date(NOW - DAY), promoMinor: N(19000) };
  const p = resolveShelf({ posPriceMinor: N(20000), manual: promo, config: CONFIG, now: NOW });
  assert.equal(p.verified, true);
  assert.equal(p.promoMinor, N(19000));
});

test('approval is per exact variant + pack: a 6-pack has no live POS price (C2-04)', () => {
  const sp = { baseSellingPrice: 20000 };
  const size = { sellingPrice: 20000 };
  const shop = { mode: 'retail' };
  assert.equal(posPriceMinorFor({ tenant: {}, shop, subProduct: sp, size, packQty: 1 }), N(20000));
  assert.equal(posPriceMinorFor({ tenant: {}, shop, subProduct: sp, size, packQty: 6 }), null);
  assert.equal(posPriceMinorFor({ tenant: {}, shop: { mode: 'wholesale' }, subProduct: sp, size, packQty: 1 }), null);
});

test('branch checks + state', () => {
  const shop = { _id: 'a'.repeat(24), name: 'Wuse 2', active: true, warehouse: 'w' };
  const branch = { enabled: false, address: { line1: '1 St', city: 'Abuja', state: 'FCT' }, addressVerifiedAt: NOW, hours: [{ day: 1, open: '10:00', close: '20:00' }] };
  const all = { vendorEnabled: true, shop, branch, hasStaffGrant: true, providerReady: true, eligibleVariantCount: 1 };
  const checks = computeBranchChecks(all);
  assert.deepEqual(checks.map((c) => c.key), ['vendor_enabled', 'pos_shop', 'warehouse', 'address_verified', 'hours', 'staff_access', 'payment_provider', 'eligible_variant']);
  assert.ok(checks.every((c) => c.ok && typeof c.label === 'string' && 'detail' in c));
  for (const [field, value, key] of [
    ['shop', { ...shop, warehouse: null }, 'warehouse'],
    ['shop', { ...shop, active: false }, 'pos_shop'],
    ['branch', { ...branch, addressVerifiedAt: null }, 'address_verified'],
    ['branch', { ...branch, hours: [] }, 'hours'],
    ['hasStaffGrant', false, 'staff_access'],
    ['providerReady', false, 'payment_provider'],
    ['eligibleVariantCount', 0, 'eligible_variant'],
    ['vendorEnabled', false, 'vendor_enabled'],
  ]) {
    const failed = computeBranchChecks({ ...all, [field]: value }).filter((c) => !c.ok).map((c) => c.key);
    assert.deepEqual(failed, [key], `${field} → ${key}`);
  }
  assert.equal(branchState({ vendorEnabled: false, branch: { enabled: true }, checks }), 'off');
  assert.equal(branchState({ vendorEnabled: true, branch: null, checks }), 'setup_needed');
  assert.equal(branchState({ vendorEnabled: true, branch: { enabled: true }, checks }), 'on');
  assert.equal(branchState({ vendorEnabled: true, branch: { enabled: true }, checks: computeBranchChecks({ ...all, eligibleVariantCount: 0 }) }), 'setup_needed');
  assert.equal(branchState({ vendorEnabled: true, branch: { enabled: false, disabledAt: NOW }, checks }), 'off');
});

test('payment provider readiness never accepts live keys', () => {
  assert.equal(isPaymentProviderConfigured({}), false);
  assert.equal(isPaymentProviderConfigured({ PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'production' }), false);
  assert.equal(isPaymentProviderConfigured({ PICKUP_PAYMENT_PROVIDER: 'stub', NODE_ENV: 'test' }), true);
  assert.equal(isPaymentProviderConfigured({ PICKUP_PAYMENT_PROVIDER: 'paystack', PAYSTACK_SECRET_KEY: 'sk_live_x' }), false);
  assert.equal(isPaymentProviderConfigured({ PICKUP_PAYMENT_PROVIDER: 'paystack', PAYSTACK_SECRET_KEY: 'sk_test_x' }), true);
});
