/**
 * DrinksHarbour vendor commission, by Arcetrix Core plan.
 *
 * SOURCE OF TRUTH: server/config/erm-plans.js (`commissionRate` on each plan), the
 * rate the marketplace actually applies. The same figures are already public in the
 * vendor FAQ on drinksharbour.com (client/apps/platform/src/app/vendors/register/data.ts).
 * Copied 2026-12-08; when either file changes, change this.
 *
 * Owner decision (2026-12-08): vendors choose COMMISSION (rates below) or MARKUP ON
 * COST (Tenant.revenueModel "markup": payout = recorded cost x (1 + agreed markup),
 * DrinksHarbour adds its own margin for the shopper price; see server/utils/pricing.js).
 * The markup percentage is agreed per vendor, so the site never quotes one.
 * Plan names must match CORE_PLANS in core.ts.
 */
export interface CommissionTier {
  plans: string;
  ratePercent: number;
}

export const MARKETPLACE_COMMISSION: CommissionTier[] = [
  { plans: "Free trial and Starter", ratePercent: 13 },
  { plans: "Growth", ratePercent: 11 },
  { plans: "Pro", ratePercent: 10 },
  { plans: "Enterprise and Venue", ratePercent: 9 },
];

const rates = MARKETPLACE_COMMISSION.map((t) => t.ratePercent);
export const COMMISSION_MIN = Math.min(...rates);
export const COMMISSION_MAX = Math.max(...rates);
