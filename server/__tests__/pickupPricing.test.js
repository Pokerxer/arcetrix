'use strict';
// Pure pricing maths for Inspect & Pay at Pickup — design 04 §1.6 worked
// examples E1–E4, conservation, shelf cap, rounding. No DB.
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  priceLine, priceBasket, feeEstimate, ceilToHundredNaira, normaliseAgreement,
  splitLine, tradeCandidateMinor, prorateFee, PickupPricingError,
} = require('../services/pickup/pricing');

const N = (naira) => naira * 100; // naira → kobo
const CONFIG = { minMarginMinor: N(1000), feeEstimateBps: 150, feeEstimateCapMinor: N(2000) };
const PCT = normaliseAgreement({ model: 'commission_pct', ratePct: 7.5 });
const FIXED = normaliseAgreement({ model: 'commission_fixed', fixedMinor: N(1500) });
const TRADE = normaliseAgreement({ model: 'trade_markup', tradeMinor: N(18500), ratePct: 8 });

test('E1: ₦20,000 single bottle — all three models give P 20,000 / V 18,500 / C 1,500 / F 300 / N 1,200', () => {
  for (const agreement of [PCT, FIXED, TRADE]) {
    const r = priceLine({ agreement, shelf: { baseMinor: N(20000) }, quantity: 1, config: CONFIG });
    assert.equal(r.pickupPriceMinor, N(20000), agreement.model);
    assert.equal(r.vendorPayoutMinor, N(18500), agreement.model);
    assert.equal(r.commissionMinor, N(1500), agreement.model);
    assert.equal(r.feeEstimateMinor, N(300), agreement.model);
    assert.equal(r.netMarginMinor, N(1200), agreement.model);
    assert.equal(r.cappedByShelf, false, agreement.model);
    assert.equal(r.eligible, true, agreement.model);
    assert.deepEqual(r.reasons, []);
  }
});

test('E1 cap case: 8.2% markup → candidate ₦20,100 is capped at the ₦20,000 shelf, never undercut', () => {
  const agreement = normaliseAgreement({ model: 'trade_markup', tradeMinor: N(18500), ratePct: 8.2 });
  assert.equal(tradeCandidateMinor(agreement), N(20100));
  const r = priceLine({ agreement, shelf: { baseMinor: N(20000) }, config: CONFIG });
  assert.equal(r.pickupPriceMinor, N(20000));
  assert.equal(r.cappedByShelf, true);
  assert.equal(r.commissionMinor, N(1500));
});

test('E2: two-line basket at 7.5% — L 114,000 / C 8,550 / V 105,450 / F 1,710 / N 6,840, eligible', () => {
  const b = priceBasket([
    { agreement: PCT, shelf: { baseMinor: N(20000) }, quantity: 3 },
    { agreement: PCT, shelf: { baseMinor: N(54000) }, quantity: 1 }, // 6-pack's own shelf price
  ], CONFIG);
  assert.equal(b.lines[0].lineTotalMinor, N(60000));
  assert.equal(b.lines[0].commissionMinor, N(4500));
  assert.equal(b.lines[0].vendorPayoutMinor, N(55500));
  assert.equal(b.lines[1].commissionMinor, N(4050));
  assert.equal(b.lines[1].vendorPayoutMinor, N(49950));
  assert.equal(b.totalMinor, N(114000));
  assert.equal(b.commissionMinor, N(8550));
  assert.equal(b.vendorPayoutMinor, N(105450));
  assert.equal(b.feeEstimateMinor, N(1710));
  assert.equal(b.netMarginMinor, N(6840));
  assert.equal(b.minMarginMinor, N(1000) * 4); // D4: per unit
  assert.equal(b.eligible, true);
  // pro-rated fee shares cover the whole fee (rounded up, never under)
  assert.ok(b.lines[0].feeEstimateMinor + b.lines[1].feeEstimateMinor >= b.feeEstimateMinor);
  assert.equal(b.lines[0].feeEstimateMinor, N(900));
});

test('E3: in-store promo ₦19,000 at 7.5% — P 19,000 / C 1,425 / V 17,575 / F 285 / N 1,140, eligible', () => {
  const r = priceLine({ agreement: PCT, shelf: { baseMinor: N(20000), promoMinor: N(19000) }, config: CONFIG });
  assert.equal(r.pickupPriceMinor, N(19000));
  assert.equal(r.commissionMinor, N(1425));
  assert.equal(r.vendorPayoutMinor, N(17575));
  assert.equal(r.feeEstimateMinor, N(285));
  assert.equal(r.netMarginMinor, N(1140));
  assert.equal(r.eligible, true);
});

test('E4: same promo under trade ₦18,500 — N 215 < minimum → margin_below_min only', () => {
  const r = priceLine({ agreement: TRADE, shelf: { baseMinor: N(20000), promoMinor: N(19000) }, config: CONFIG });
  assert.equal(r.pickupPriceMinor, N(19000));
  assert.equal(r.commissionMinor, N(500));
  assert.equal(r.feeEstimateMinor, N(285));
  assert.equal(r.netMarginMinor, N(215));
  assert.equal(r.hardIneligible, false);
  assert.deepEqual(r.reasons, ['margin_below_min']);
});

test('E4: shelf ₦18,000 below trade ₦18,500 → hard-ineligible (above_shelf; promotion_mismatch when only the promo breaks it)', () => {
  const regular = priceLine({ agreement: TRADE, shelf: { baseMinor: N(18000) }, config: CONFIG });
  assert.equal(regular.hardIneligible, true);
  assert.ok(regular.reasons.includes('above_shelf'));
  assert.equal(regular.vendorPayoutMinor + regular.commissionMinor, regular.lineTotalMinor);
  const promo = priceLine({ agreement: TRADE, shelf: { baseMinor: N(20000), promoMinor: N(18000) }, config: CONFIG });
  assert.equal(promo.hardIneligible, true);
  assert.ok(promo.reasons.includes('promotion_mismatch'));
  assert.ok(!promo.reasons.includes('above_shelf'));
});

test('fixed commission ≥ price is hard-ineligible', () => {
  const big = normaliseAgreement({ model: 'commission_fixed', fixedMinor: N(20000) });
  const r = priceLine({ agreement: big, shelf: { baseMinor: N(20000) }, config: CONFIG });
  assert.equal(r.hardIneligible, true);
  assert.equal(r.eligible, false);
});

test('pinned (confirmed) price above shelf → above_shelf; above promo only → promotion_mismatch', () => {
  assert.deepEqual(priceLine({ agreement: PCT, shelf: { baseMinor: N(19000) }, config: CONFIG, pinnedUnitPriceMinor: N(20000) }).reasons.slice(0, 1), ['above_shelf']);
  const r = priceLine({ agreement: PCT, shelf: { baseMinor: N(20000), promoMinor: N(19000) }, config: CONFIG, pinnedUnitPriceMinor: N(20000) });
  assert.ok(r.reasons.includes('promotion_mismatch'));
  assert.ok(!r.reasons.includes('above_shelf'));
});

test('conservation V + C = L holds exactly across awkward prices, rates and quantities', () => {
  const rates = [0.01, 1, 2.5, 7.49, 7.5, 12.33, 33.33, 99.99];
  const prices = [1, 99, 101, 4999, 33333, 1999999, 12345678];
  for (const ratePct of rates) {
    const agreement = normaliseAgreement({ model: 'commission_pct', ratePct });
    for (const p of prices) {
      for (const q of [1, 2, 3, 7, 13]) {
        const s = splitLine(agreement, p, q);
        assert.equal(s.vendorPayoutMinor + s.commissionMinor, s.lineTotalMinor);
        assert.ok(Number.isSafeInteger(s.commissionMinor) && Number.isSafeInteger(s.vendorPayoutMinor));
      }
    }
  }
});

test('commission % rounds half-up per line, in kobo', () => {
  const a = normaliseAgreement({ model: 'commission_pct', ratePct: 7.5 });
  assert.equal(splitLine(a, 10, 1).commissionMinor, 1); // 0.75 → 1
  assert.equal(splitLine(a, 2, 1).commissionMinor, 0); // 0.15 → 0
  const half = normaliseAgreement({ model: 'commission_pct', ratePct: 50 });
  assert.equal(splitLine(half, 1, 1).commissionMinor, 1); // 0.5 → 1 (half-up)
});

test('trade rounding ceils to whole ₦100 and uses exact integer maths', () => {
  assert.equal(ceilToHundredNaira(N(19980)), N(20000));
  assert.equal(ceilToHundredNaira(N(20000)), N(20000));
  assert.equal(ceilToHundredNaira(N(20000) + 1), N(20100));
  const exact = normaliseAgreement({ model: 'trade_markup', tradeMinor: N(10000), ratePct: 10 });
  assert.equal(tradeCandidateMinor(exact), N(11000)); // no float creep to 11,100
  const abs = normaliseAgreement({ model: 'trade_markup', tradeMinor: N(18500), markupMinor: N(1450) });
  assert.equal(tradeCandidateMinor(abs), N(20000));
});

test('fee estimate rounds UP to kobo and is capped', () => {
  assert.equal(feeEstimate(N(20000), CONFIG), N(300));
  assert.equal(feeEstimate(1, CONFIG), 1); // 0.015 kobo → 1
  assert.equal(feeEstimate(67, CONFIG), 2); // 1.005 → 2
  assert.equal(feeEstimate(N(200000), CONFIG), N(2000)); // 3,000 capped at 2,000
  assert.equal(feeEstimate(0, CONFIG), 0);
});

test('prorateFee shares round up and sum to at least the fee', () => {
  const shares = prorateFee(100, [1, 1, 1]);
  assert.deepEqual(shares, [34, 34, 34]);
  assert.deepEqual(prorateFee(0, [5, 5]), [0, 0]);
});

test('basket fails when lines pass alone but the basket margin does not', () => {
  // two units each N exactly at the per-unit minimum with q=1 fee; basket fee is the same per kobo → stays at minimum
  const tight = { ...CONFIG, minMarginMinor: N(1200) };
  const b = priceBasket([{ agreement: PCT, shelf: { baseMinor: N(20000) }, quantity: 1 }], tight);
  assert.equal(b.eligible, true);
  const fails = priceBasket([{ agreement: PCT, shelf: { baseMinor: N(20000) }, quantity: 1 }], { ...CONFIG, minMarginMinor: N(1201) });
  assert.equal(fails.eligible, false);
  assert.ok(fails.reasons.includes('margin_below_min'));
});

test('invalid agreements are rejected', () => {
  assert.throws(() => normaliseAgreement({ model: 'markup' }), PickupPricingError);
  assert.throws(() => normaliseAgreement({ model: 'commission_pct', ratePct: 100 }), PickupPricingError);
  assert.throws(() => normaliseAgreement({ model: 'commission_pct', ratePct: 7.555 }), PickupPricingError);
  assert.throws(() => normaliseAgreement({ model: 'commission_pct', ratePct: 0 }), PickupPricingError);
  assert.throws(() => normaliseAgreement({ model: 'commission_fixed', fixedMinor: 10.5 }), PickupPricingError);
  assert.throws(() => normaliseAgreement({ model: 'trade_markup', tradeMinor: N(100) }), PickupPricingError);
  assert.throws(() => normaliseAgreement({ model: 'trade_markup', tradeMinor: N(100), ratePct: 5, markupMinor: 5 }), PickupPricingError);
});
