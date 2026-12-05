import { expect, it } from 'vitest';
import type { FirstOrderPerkProbe } from 'commerce-core';
import {
  STANDING_FREE_DELIVERY_FALLBACK,
  compactNaira,
  describeFirstOrderPerkOffer,
  describeFreeShippingMeter,
  freeShippingMeter,
  isAbujaState,
  resolveStandingThresholds,
  standingFreeDeliveryCompact,
  standingFreeDeliveryForState,
  standingFreeDeliverySummary,
} from './promoCopy';

const naira = (value: number) => `₦${value.toLocaleString()}`;
const firstOrderProbe: FirstOrderPerkProbe = {
  signedIn: true,
  eligible: true,
  reason: 'ok',
  waivedAmount: 0,
  payableFee: 0,
  minSubtotal: 50_000,
  maxWaiver: 5_000,
  states: ['FCT - Abuja'],
};

it('falls back to the published standing thresholds when no server data has loaded', () => {
  expect(resolveStandingThresholds(null)).toEqual({
    fctThreshold: 2_000_000,
    elsewhereThreshold: 10_000_000,
  });
});

it('prefers the thresholds the server published on the perk probe', () => {
  expect(
    resolveStandingThresholds({
      standingFreeDelivery: { fctThreshold: 3_000_000, elsewhereThreshold: 12_000_000 },
    }),
  ).toEqual({ fctThreshold: 3_000_000, elsewhereThreshold: 12_000_000 });
});

it('mirrors the server destination rule for Abuja/FCT', () => {
  expect(isAbujaState('FCT - Abuja')).toBe(true);
  expect(isAbujaState('Federal Capital Territory')).toBe(true);
  expect(isAbujaState('Abuja')).toBe(true);
  expect(isAbujaState('Lagos')).toBe(false);
  expect(isAbujaState('')).toBe(false);
  expect(isAbujaState(null)).toBe(false);
});

it('formats the abbreviated naira style used in DELIVERY_COPY.compact', () => {
  expect(compactNaira(2_000_000)).toBe('₦2m');
  expect(compactNaira(10_000_000)).toBe('₦10m');
  expect(compactNaira(50_000)).toBe('₦50,000');
  expect(compactNaira(2_045_000)).toBe('₦2,045,000');
});

it('states both standing minimums in every standing free-delivery line', () => {
  const t = STANDING_FREE_DELIVERY_FALLBACK;
  expect(standingFreeDeliverySummary(t)).toBe(
    'Free delivery: ₦2,000,000+ in Abuja/FCT; ₦10,000,000+ elsewhere.',
  );
  expect(standingFreeDeliveryCompact(t)).toBe('Abuja/FCT ₦2m+ · Other states ₦10m+');
  expect(standingFreeDeliveryForState('FCT - Abuja', t.fctThreshold)).toBe(
    'Free delivery on orders of ₦2,000,000+ in Abuja/FCT — calculated at checkout.',
  );
  expect(standingFreeDeliveryForState('Lagos', t.elsewhereThreshold)).toBe(
    'Free delivery on orders of ₦10,000,000+ to Lagos — calculated at checkout.',
  );
});

it('uses a server threshold for a destination verbatim, not the local constants', () => {
  expect(standingFreeDeliveryForState('Lagos', 9_500_000)).toBe(
    'Free delivery on orders of ₦9,500,000+ to Lagos — calculated at checkout.',
  );
});

it('meters progress toward the Abuja/FCT threshold', () => {
  expect(freeShippingMeter(500_000, STANDING_FREE_DELIVERY_FALLBACK)).toEqual({
    remaining: 1_500_000,
    progress: 25,
  });
  expect(freeShippingMeter(3_000_000, STANDING_FREE_DELIVERY_FALLBACK)).toEqual({
    remaining: 0,
    progress: 100,
  });
});

it('cart meter copy names the program, both minimums and checkout — never a bare promise', () => {
  const meter = describeFreeShippingMeter(48_000, STANDING_FREE_DELIVERY_FALLBACK, naira);
  expect(meter.remaining).toBe(1_952_000);
  expect(meter.remainingLabel).toBe(
    'Add ₦1,952,000 more for free delivery in Abuja/FCT (₦2m+) · other states ₦10m+ · calculated at checkout',
  );
  expect(meter.remainingTail).toBe(
    'more for free delivery in Abuja/FCT (₦2m+) · other states ₦10m+ · calculated at checkout',
  );

  const unlocked = describeFreeShippingMeter(2_000_000, STANDING_FREE_DELIVERY_FALLBACK, naira);
  expect(unlocked.remainingLabel).toBeNull();
  expect(unlocked.remainingTail).toBeNull();
  expect(unlocked.unlockedLabel).toBe(
    'Subtotal meets the Abuja/FCT free delivery minimum (₦2m+) · other states ₦10m+ · confirmed at checkout',
  );
});

it('follows server thresholds in the meter copy when they differ', () => {
  const meter = describeFreeShippingMeter(
    0,
    { fctThreshold: 3_000_000, elsewhereThreshold: 12_000_000 },
    naira,
  );
  expect(meter.remainingLabel).toBe(
    'Add ₦3,000,000 more for free delivery in Abuja/FCT (₦3m+) · other states ₦12m+ · calculated at checkout',
  );
});

it('keeps the two programs distinct: the perk is ₦50,000 + sign-in, the standing program is the thresholds', () => {
  const guest = describeFirstOrderPerkOffer({
    ...firstOrderProbe, signedIn: false, eligible: false, reason: 'not_signed_in',
  }, { subtotal: 48_000 });
  expect(guest?.detail).toBe('Orders of ₦50,000+ to Abuja/FCT. Sign in to claim.');

  const standing = standingFreeDeliverySummary(STANDING_FREE_DELIVERY_FALLBACK);
  expect(standing).not.toMatch(/50,000/);
  expect(standing).not.toMatch(/sign in/i);
});

it('uses the probe terms and preserves a shortfall under one naira', () => {
  const offer = describeFirstOrderPerkOffer({
    ...firstOrderProbe, minSubtotal: 60_000, maxWaiver: 6_000, states: ['Lagos'],
  }, { subtotal: 59_999.50 });
  expect(offer).toEqual({
    headline: 'Up to ₦6,000 off first delivery',
    detail: 'Orders of ₦60,000+ to Lagos. Add ₦0.5 to reach the minimum.',
    cta: null,
  });
});

it.each(['already_purchased', 'disabled', 'outside_zone', 'no_fee'] as const)(
  'hides the first-order promo for a %s verdict',
  reason => {
    expect(describeFirstOrderPerkOffer({ ...firstOrderProbe, eligible: false, reason })).toBeNull();
  },
);
