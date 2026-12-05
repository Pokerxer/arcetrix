/**
 * One source of truth for free-delivery and first-order-perk promo copy on the
 * platform storefront (audit item 3). Two separate programs — never blend
 * them, and never promise either one without its conditions:
 *
 *  (a) First-order perk — rules are server-owned
 *      (`GET /api/shipping/first-order-perk`, `services/firstOrderPerk.helpers.js`):
 *      minimum ₦50,000, account required, Abuja/FCT only, up to ₦5,000 off.
 *  (b) Standing free delivery — thresholds are server-owned
 *      (`server/data/shipping-zones.js`): ₦2,000,000+ in Abuja/FCT,
 *      ₦10,000,000+ elsewhere in Nigeria.
 *
 * Thresholds are read from server data wherever a surface already holds a
 * server verdict (the perk probe, a delivery estimate or a shipping quote).
 * The constants below only cover the brief window before that data loads and
 * mirror the server's current values — when the server changes, this module
 * keeps working and the copy follows the next response.
 */

import { describeFirstOrderPerk, formatNaira, type FirstOrderPerkProbe, type StandingFreeDelivery } from 'commerce-core';
import { DELIVERY_COPY } from './deliveryCopy';

/** Mirrors `FREE_THRESHOLD` / `FREE_THRESHOLD_OUTSIDE` in server/data/shipping-zones.js. */
export const STANDING_FREE_DELIVERY_FALLBACK: StandingFreeDelivery = {
  fctThreshold: 2_000_000,
  elsewhereThreshold: 10_000_000,
};

export type StandingThresholds = StandingFreeDelivery;

/**
 * Server-backed thresholds when a surface has the perk probe (or any object
 * carrying `standingFreeDelivery`), falling back to the published constants.
 */
export function resolveStandingThresholds(
  probe?: { standingFreeDelivery?: StandingFreeDelivery | null } | null,
): StandingThresholds {
  const server = probe?.standingFreeDelivery;
  if (server && server.fctThreshold > 0 && server.elsewhereThreshold > 0) {
    return { fctThreshold: server.fctThreshold, elsewhereThreshold: server.elsewhereThreshold };
  }
  return { ...STANDING_FREE_DELIVERY_FALLBACK };
}

/** Same destination test as the server's `getFreeThreshold`. */
export function isAbujaState(state?: string | null): boolean {
  return !!state && /federal capital territory|fct|abuja/i.test(state);
}

/** The probe assumes a qualifying address and does not quote a fee. */
export function describeFirstOrderPerkOffer(
  perk: FirstOrderPerkProbe | null,
  { subtotal, returnTo }: { subtotal?: number; returnTo?: string } = {},
) {
  const promo = describeFirstOrderPerk(perk, { returnTo });
  if (!perk || !promo.show || !perk.states?.length) return null;

  const destinations = perk.states.map(state => isAbujaState(state) ? 'Abuja/FCT' : state).join(', ');
  const terms = `Orders of ${formatNaira(perk.minSubtotal)}+ to ${destinations}.`;
  const shortfall = subtotal === undefined ? 0 : perk.minSubtotal - subtotal;
  const nextStep = promo.cta ? ' Sign in to claim.' : shortfall > 0
    ? ` Add ₦${shortfall.toLocaleString('en-NG', { maximumFractionDigits: 2 })} to reach the minimum.`
    : '';

  return {
    headline: `Up to ${formatNaira(perk.maxWaiver)} off first delivery`,
    detail: terms + nextStep,
    cta: promo.cta,
  };
}

/** `₦2m` / `₦10m` — the abbreviated style already used in DELIVERY_COPY.compact. */
export function compactNaira(amount: number): string {
  if (amount >= 1_000_000 && amount % 100_000 === 0) {
    return `₦${amount / 1_000_000}m`;
  }
  return formatNaira(amount);
}

/** Full sentence: 'Free delivery: ₦2,000,000+ in Abuja/FCT; ₦10,000,000+ elsewhere.' */
export function standingFreeDeliverySummary(thresholds: StandingThresholds): string {
  if (
    thresholds.fctThreshold === STANDING_FREE_DELIVERY_FALLBACK.fctThreshold &&
    thresholds.elsewhereThreshold === STANDING_FREE_DELIVERY_FALLBACK.elsewhereThreshold
  ) {
    return DELIVERY_COPY.summary;
  }
  return `Free delivery: ${formatNaira(thresholds.fctThreshold)}+ in Abuja/FCT; ${formatNaira(thresholds.elsewhereThreshold)}+ elsewhere.`;
}

/** Trust-row line: 'Abuja/FCT ₦2m+ · Other states ₦10m+' (matches DELIVERY_COPY.compact). */
export function standingFreeDeliveryCompact(thresholds: StandingThresholds): string {
  return `Abuja/FCT ${compactNaira(thresholds.fctThreshold)}+ · Other states ${compactNaira(thresholds.elsewhereThreshold)}+`;
}

/**
 * Destination-specific line, backed by a threshold the server already returned
 * for that state (estimate/quote). States what the offer is, the minimum, and
 * that checkout confirms it:
 * 'Free delivery on orders of ₦10,000,000+ to Lagos — calculated at checkout.'
 */
export function standingFreeDeliveryForState(
  state: string | null | undefined,
  threshold: number,
): string {
  const place = isAbujaState(state) ? 'in Abuja/FCT' : state ? `to ${state}` : 'in Abuja/FCT';
  return `Free delivery on orders of ${formatNaira(threshold)}+ ${place} — calculated at checkout.`;
}

/** Remaining shortfall and 0–100 progress toward the Abuja/FCT threshold. */
export function freeShippingMeter(
  cartTotal: number,
  thresholds: StandingThresholds,
): { remaining: number; progress: number } {
  const remaining = Math.max(0, thresholds.fctThreshold - cartTotal);
  const progress = Math.min(100, (cartTotal / thresholds.fctThreshold) * 100);
  return { remaining, progress };
}

/**
 * Copy for the cart/drawer free-delivery meters. The meter targets the
 * Abuja/FCT threshold (the first hurdle); the label always names both
 * minimums and the fact that checkout confirms the fee, so a shopper bound for
 * another state is never promised a free delivery the ₦2m meter cannot grant.
 *
 * `remainingLabel` is the whole line; `remainingTail` is the part after the
 * shortfall amount, for callers that highlight the amount itself.
 */
export function describeFreeShippingMeter(
  cartTotal: number,
  thresholds: StandingThresholds,
  formatPrice: (amount: number) => string,
): {
  remaining: number;
  progress: number;
  remainingLabel: string | null;
  remainingTail: string | null;
  unlockedLabel: string;
} {
  const { remaining, progress } = freeShippingMeter(cartTotal, thresholds);
  const fct = `${compactNaira(thresholds.fctThreshold)}+`;
  const elsewhere = `${compactNaira(thresholds.elsewhereThreshold)}+`;
  const tail = `more for free delivery in Abuja/FCT (${fct}) · other states ${elsewhere} · calculated at checkout`;
  return {
    remaining,
    progress,
    remainingLabel: remaining > 0 ? `Add ${formatPrice(remaining)} ${tail}` : null,
    remainingTail: remaining > 0 ? tail : null,
    unlockedLabel: `Subtotal meets the Abuja/FCT free delivery minimum (${fct}) · other states ${elsewhere} · confirmed at checkout`,
  };
}
