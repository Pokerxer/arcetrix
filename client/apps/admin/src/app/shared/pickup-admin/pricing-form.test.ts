import { describe, expect, test } from 'vitest';
import { buildPricingTerms, formFromAgreement, canSavePricing, EMPTY_PRICING_FORM, needsPricingFirst, otherReasonLabels, pricingBlockers, termsKey } from './pricing-form';
import type { PricingPreview } from './types';

const preview = (over: Partial<PricingPreview> = {}): PricingPreview => ({
  pickupPriceMinor: 2000000,
  shelfPriceMinor: 2000000,
  vendorPayoutMinor: 1850000,
  commissionMinor: 150000,
  feeEstimateMinor: 30000,
  netMarginMinor: 120000,
  minMarginMinor: 100000,
  cappedByShelf: false,
  eligible: true,
  reasons: [],
  ...over,
});

describe('buildPricingTerms', () => {
  test('sends only the chosen model fields, money in kobo', () => {
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, ratePct: '7.5' })).toEqual({ ok: true, terms: { model: 'commission_pct', ratePct: 7.5 } });
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, model: 'commission_fixed', fixedNaira: '1,500', ratePct: '9' })).toEqual({ ok: true, terms: { model: 'commission_fixed', fixedMinor: 150000 } });
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, model: 'trade_markup', tradeNaira: '18500', markupNaira: '1500' })).toEqual({
      ok: true,
      terms: { model: 'trade_markup', tradeMinor: 1850000, markupMinor: 150000 },
    });
  });
  test('rejects invalid input', () => {
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, ratePct: '0' }).ok).toBe(false);
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, ratePct: '100' }).ok).toBe(false);
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, model: 'commission_fixed', fixedNaira: '0' }).ok).toBe(false);
    expect(buildPricingTerms({ ...EMPTY_PRICING_FORM, model: 'trade_markup', tradeNaira: '18500', markupNaira: '' }).ok).toBe(false);
  });
  test('termsKey changes only with terms', () => {
    expect(termsKey({ model: 'commission_pct', ratePct: 7.5 })).toBe(termsKey({ model: 'commission_pct', ratePct: 7.5 }));
    expect(termsKey({ model: 'commission_pct', ratePct: 7.5 })).not.toBe(termsKey({ model: 'commission_pct', ratePct: 8 }));
  });
});

describe('save gating uses server preview only', () => {
  test('clean preview + agreement can save', () => {
    expect(canSavePricing(preview(), true)).toBe(true);
    expect(pricingBlockers(preview(), true)).toEqual([]);
  });
  test('missing preview or agreement blocks', () => {
    expect(canSavePricing(null, true)).toBe(false);
    expect(canSavePricing(preview(), false)).toBe(false);
    expect(pricingBlockers(preview(), false)).toEqual(['Vendor must agree to the payout.']);
  });
  test('pricing reasons block with server numbers', () => {
    const p = preview({ reasons: ['above_shelf', 'margin_below_min'], pickupPriceMinor: 2050000, netMarginMinor: 26000 });
    expect(canSavePricing(p, true)).toBe(false);
    expect(pricingBlockers(p, true)).toEqual(['Pickup total ₦20,500 is above shelf ₦20,000.', 'Net margin ₦260 is below the ₦1,000 minimum.']);
    expect(canSavePricing(preview({ reasons: ['shelf_unverified'] }), true)).toBe(false);
    expect(canSavePricing(preview({ reasons: ['promotion_mismatch'] }), true)).toBe(false);
  });
  test('non-pricing reasons do not block saving terms', () => {
    const p = preview({ reasons: ['insufficient_stock', 'not_approved'], eligible: false });
    expect(canSavePricing(p, true)).toBe(true);
    expect(otherReasonLabels(p)).toEqual(['Insufficient stock', 'Not approved']);
  });
  test('approve requires accepted terms and a verified shelf first (server PRICING_REQUIRED)', () => {
    const accepted = { model: 'commission_pct', vendorAcceptedAt: '2026-12-12T00:00:00Z' };
    expect(needsPricingFirst({ shelf: null, agreement: accepted })).toBe(true);
    expect(needsPricingFirst({ shelf: { priceMinor: 2000000 }, agreement: null })).toBe(true);
    expect(needsPricingFirst({ shelf: { priceMinor: 2000000 }, agreement: { model: 'commission_pct', vendorAcceptedAt: null } })).toBe(true);
    expect(needsPricingFirst({ shelf: { priceMinor: 2000000 }, agreement: accepted })).toBe(false);
  });
});

describe('trade markup sends exactly one of markupMinor or ratePct', () => {
  const base = { ...EMPTY_PRICING_FORM, model: 'trade_markup' as const, tradeNaira: '18500', markupNaira: '1500', markupPct: '8' };
  test('naira mode', () => {
    expect(buildPricingTerms({ ...base, markupMode: 'naira' })).toEqual({ ok: true, terms: { model: 'trade_markup', tradeMinor: 1850000, markupMinor: 150000 } });
  });
  test('percent mode', () => {
    expect(buildPricingTerms({ ...base, markupMode: 'pct' })).toEqual({ ok: true, terms: { model: 'trade_markup', tradeMinor: 1850000, ratePct: 8 } });
    expect(buildPricingTerms({ ...base, markupMode: 'pct', markupPct: '1000' }).ok).toBe(false);
    expect(buildPricingTerms({ ...base, markupMode: 'pct', markupPct: '8.125' }).ok).toBe(false);
  });
  test('prefills from saved agreement', () => {
    const common = { fixedMinor: null, version: 2, vendorAcceptedAt: '2026-12-12' };
    expect(formFromAgreement(null)).toEqual(EMPTY_PRICING_FORM);
    expect(formFromAgreement({ ...common, model: 'commission_pct', ratePct: 7.5, tradeMinor: null, markupMinor: null })).toMatchObject({ model: 'commission_pct', ratePct: '7.5' });
    expect(formFromAgreement({ ...common, model: 'trade_markup', ratePct: 8, tradeMinor: 1850000, markupMinor: null })).toMatchObject({ markupMode: 'pct', markupPct: '8', tradeNaira: '18500' });
    expect(formFromAgreement({ ...common, model: 'trade_markup', ratePct: null, tradeMinor: 1850000, markupMinor: 150000 })).toMatchObject({ markupMode: 'naira', markupNaira: '1500' });
  });
});
