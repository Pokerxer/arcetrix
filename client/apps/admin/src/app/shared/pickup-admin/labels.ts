// Human labels + chip tones for every code the pickup admin API returns.
// Unknown codes never crash a screen: they fall back to a readable label.
import type {
  ApprovalStatus,
  BranchState,
  EligibilityFilter,
  PricingModel,
  ReasonCode,
  ReconciliationFlag,
  ReconciliationStatus,
  ShelfSource,
} from './types';

export type ChipTone =
  'neutral' | 'warning' | 'info' | 'success' | 'danger' | 'review';

export const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: 'border-gray-200 bg-gray-100 text-gray-600',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  danger: 'border-red-200 bg-red-50 text-red-800',
  review: 'border-purple-200 bg-purple-50 text-purple-800',
};

export interface ChipMeta {
  label: string;
  tone: ChipTone;
}

/** Eligibility reason codes (RESUME §2). Spelling: `promotion_mismatch`. */
export const REASON_META: Record<ReasonCode, ChipMeta> = {
  vendor_off: { label: 'Vendor pickup off', tone: 'neutral' },
  branch_off: { label: 'Branch pickup off', tone: 'neutral' },
  not_approved: { label: 'Not approved', tone: 'neutral' },
  paused: { label: 'Paused', tone: 'neutral' },
  shelf_unverified: { label: 'Shelf price not verified', tone: 'warning' },
  above_shelf: { label: 'Pickup total above shelf', tone: 'danger' },
  margin_below_min: { label: 'Margin below minimum', tone: 'danger' },
  promotion_mismatch: { label: 'Promotion mismatch', tone: 'warning' },
  insufficient_stock: { label: 'Insufficient stock', tone: 'warning' },
};

export function humanizeCode(code: string): string {
  const words = code
    .replace(/^PICKUP_/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Unknown';
}

export function reasonMeta(code: string): ChipMeta {
  return (
    (REASON_META as Record<string, ChipMeta>)[code] ?? {
      label: humanizeCode(code),
      tone: 'warning',
    }
  );
}

export const BRANCH_STATE_META: Record<BranchState, ChipMeta> = {
  off: { label: 'Off', tone: 'neutral' },
  setup_needed: { label: 'Setup needed', tone: 'warning' },
  on: { label: 'On', tone: 'success' },
};

export function branchStateMeta(state: string): ChipMeta {
  return (
    (BRANCH_STATE_META as Record<string, ChipMeta>)[state] ?? {
      label: 'Status unavailable',
      tone: 'neutral',
    }
  );
}

export const APPROVAL_META: Record<ApprovalStatus, ChipMeta> = {
  not_approved: { label: 'Not approved', tone: 'neutral' },
  approved: { label: 'Approved', tone: 'success' },
  paused: { label: 'Paused', tone: 'neutral' },
};

export function approvalMeta(status: string): ChipMeta {
  return (
    (APPROVAL_META as Record<string, ChipMeta>)[status] ?? {
      label: humanizeCode(status),
      tone: 'neutral',
    }
  );
}

/**
 * The eligibility cell. Approval (manual) and eligibility (computed) are two
 * truths; an approved row can still be ineligible.
 */
export function eligibilityMeta(row: {
  approval: string;
  eligible: boolean;
}): ChipMeta {
  if (row.approval === 'paused') return { label: 'Paused', tone: 'neutral' };
  if (row.approval !== 'approved')
    return { label: 'Not approved', tone: 'neutral' };
  return row.eligible
    ? { label: 'Eligible', tone: 'success' }
    : { label: 'Approved but ineligible', tone: 'warning' };
}

export const ELIGIBILITY_FILTERS: {
  value: EligibilityFilter;
  label: string;
}[] = [
  { value: 'all', label: 'All' },
  { value: 'approved', label: 'Approved' },
  { value: 'eligible', label: 'Eligible now' },
  { value: 'ineligible', label: 'Ineligible' },
  { value: 'not_approved', label: 'Not approved' },
  { value: 'paused', label: 'Paused' },
];

export const PRICING_MODEL_LABELS: Record<PricingModel, string> = {
  commission_pct: 'Commission (%)',
  commission_fixed: 'Commission (fixed ₦ per unit)',
  trade_markup: 'Trade price + markup',
};

export const SHELF_SOURCE_LABELS: Record<ShelfSource, string> = {
  pos_record: 'POS price record',
  field_check: 'Field check (in-store visit)',
  vendor_list: 'Vendor price list',
};

export function shelfSourceLabel(source: string | null | undefined): string {
  if (!source) return 'unknown source';
  if (source === 'pos_live') return 'Live POS price';
  return (
    (SHELF_SOURCE_LABELS as Record<string, string>)[source] ??
    humanizeCode(source)
  );
}

export const RECON_STATUS_OPTIONS: {
  value: ReconciliationStatus | '';
  label: string;
}[] = [
  { value: '', label: 'All statuses' },
  { value: 'awaiting_payment', label: 'Awaiting payment' },
  { value: 'paid_uncollected', label: 'Paid, not collected' },
  { value: 'collected', label: 'Collected' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'suspense', label: 'In suspense' },
];

export const RECON_FLAG_META: Record<ReconciliationFlag, ChipMeta> = {
  out_of_balance: { label: 'Out of balance', tone: 'danger' },
  missing_sale: { label: 'Missing POS sale', tone: 'danger' },
  missing_stock: { label: 'Missing stock deduction', tone: 'danger' },
  duplicate_commission: { label: 'Duplicate commission', tone: 'danger' },
  suspense_open: { label: 'Suspense open', tone: 'review' },
  fee_unknown: { label: 'Fee unknown', tone: 'warning' },
  uncollected_overdue: { label: 'Uncollected — overdue', tone: 'warning' },
  journal_missing: { label: 'Vendor books not posted', tone: 'warning' },
};

export function reconFlagMeta(
  flag: string | null | undefined
): ChipMeta | null {
  if (!flag) return null;
  return (
    (RECON_FLAG_META as Record<string, ChipMeta>)[flag] ?? {
      label: humanizeCode(flag),
      tone: 'warning',
    }
  );
}

export const LEDGER_META: Record<string, ChipMeta> = {
  balanced: { label: 'Balanced', tone: 'success' },
  out_of_balance: { label: 'Out of balance', tone: 'danger' },
  suspense: { label: 'Suspense', tone: 'review' },
};

export function ledgerMeta(ledger: string): ChipMeta {
  return (
    LEDGER_META[ledger] ?? { label: humanizeCode(ledger), tone: 'neutral' }
  );
}

const RESERVATION_STATE_META: Record<string, ChipMeta> = {
  reserved_unconfirmed: { label: 'Needs confirmation', tone: 'warning' },
  confirmed_held: { label: 'Ready for pickup', tone: 'info' },
  awaiting_payment: { label: 'Awaiting payment', tone: 'info' },
  paid: { label: 'Paid — ready to hand over', tone: 'success' },
  paid_uncollected: { label: 'Paid, not collected', tone: 'warning' },
  handed_over: { label: 'Handed over', tone: 'success' },
  collected: { label: 'Collected', tone: 'success' },
  declined: { label: 'Declined', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired_unpaid: { label: 'Expired unpaid', tone: 'neutral' },
  refund_pending: { label: 'Refund pending', tone: 'review' },
  refunded: { label: 'Refunded', tone: 'neutral' },
};

export function reservationStateMeta(state: string): ChipMeta {
  return (
    RESERVATION_STATE_META[state] ?? {
      label: humanizeCode(state),
      tone: 'neutral',
    }
  );
}

// Exact action names written by server/services/pickup/admin.js.
const AUDIT_ACTION_LABELS: Record<string, string> = {
  PICKUP_CONFIG_UPDATE: 'Pickup settings changed',
  PICKUP_VENDOR_ENABLE: 'Vendor pickup turned on',
  PICKUP_VENDOR_DISABLE: 'Vendor pickup turned off',
  PICKUP_BRANCH_UPDATE: 'Branch details updated',
  PICKUP_BRANCH_ADDRESS_VERIFY: 'Pickup address verified',
  PICKUP_BRANCH_ENABLE: 'Branch enabled',
  PICKUP_BRANCH_DISABLE: 'Branch disabled',
  PICKUP_VARIANT_APPROVE: 'Variant approved',
  PICKUP_VARIANT_PAUSE: 'Variant paused',
  PICKUP_VARIANT_UNAPPROVE: 'Variant approval revoked',
  PICKUP_PRICING_UPDATE: 'Pricing saved',
  PICKUP_SHELF_UPDATE: 'Shelf price recorded',
  PICKUP_ACCESS_DENIED: 'Access denied',
};

export const AUDIT_ACTION_OPTIONS = Object.entries(AUDIT_ACTION_LABELS).map(
  ([value, label]) => ({ value, label })
);

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? humanizeCode(action);
}

/** Branch readiness checks, in server order (server/services/pickup/branchChecks.js). */
export const BRANCH_CHECK_LABELS: Record<string, string> = {
  vendor_enabled: 'Vendor switched on for pickup',
  pos_shop: 'Active POS shop',
  warehouse: 'Shop linked to a stock location',
  address_verified: 'Public pickup address verified',
  hours: 'Pickup hours set',
  staff_access: 'Cashier access to this shop',
  payment_provider: 'Payment provider configured',
  eligible_variant: 'At least one approved, eligible variant',
};
export const BRANCH_CHECK_ORDER = Object.keys(BRANCH_CHECK_LABELS);

export function branchCheckLabel(check: { key: string; label?: string }): string {
  return BRANCH_CHECK_LABELS[check.key] ?? check.label ?? humanizeCode(check.key);
}

/** Sort checks into the server's documented order; unknown keys go last, stable. */
export function orderChecks<T extends { key: string }>(checks: T[]): T[] {
  const rank = (key: string) => {
    const i = BRANCH_CHECK_ORDER.indexOf(key);
    return i === -1 ? BRANCH_CHECK_ORDER.length : i;
  };
  return checks
    .map((check, index) => ({ check, index }))
    .sort((x, y) => rank(x.check.key) - rank(y.check.key) || x.index - y.index)
    .map(({ check }) => check);
}

export function auditResultMeta(result: string | null | undefined): ChipMeta | null {
  if (!result || result === 'success') return null;
  return { label: result === 'failure' ? 'Failed' : humanizeCode(result), tone: 'danger' };
}
