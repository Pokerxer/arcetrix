// Contract types for the platform-admin "Inspect & Pay at Pickup" API.
// Source of truth: docs/superpowers/specs/RESUME-inspect-pay-pickup.md §3.1 + §3.4.
// Money is integer kobo (`*Minor`), NGN only. Fields the contract leaves open
// (address, hours) are typed loosely and rendered through formatters.

export type ReasonCode =
  | 'vendor_off'
  | 'branch_off'
  | 'not_approved'
  | 'paused'
  | 'shelf_unverified'
  | 'above_shelf'
  | 'margin_below_min'
  | 'promotion_mismatch'
  | 'insufficient_stock';

export type BranchState = 'off' | 'setup_needed' | 'on';
export type ApprovalStatus = 'not_approved' | 'approved' | 'paused';
export type PricingModel =
  'commission_pct' | 'commission_fixed' | 'trade_markup';
/** Sources an admin may record. Rows may also report 'pos_live' (read-only). */
export type ShelfSource = 'pos_record' | 'field_check' | 'vendor_list';

/** Server shape (server/services/pickup/admin.js). A string is accepted as line1 on write. */
export interface PickupAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  landmark?: string;
}

/** day: 0 = Sunday … 6 = Saturday; open/close 'HH:MM' with open < close. */
export interface HoursRow {
  day: number;
  open: string;
  close: string;
}

export type BranchCheckKey =
  | 'vendor_enabled'
  | 'pos_shop'
  | 'warehouse'
  | 'address_verified'
  | 'hours'
  | 'staff_access'
  | 'payment_provider'
  | 'eligible_variant';

export interface AgreementView {
  model: PricingModel;
  ratePct: number | null;
  fixedMinor: number | null;
  tradeMinor: number | null;
  markupMinor: number | null;
  version: number;
  vendorAcceptedAt: string | null;
}

export type EligibilityFilter =
  'all' | 'eligible' | 'ineligible' | 'not_approved' | 'approved' | 'paused';

export interface BranchCheck {
  key: string;
  ok: boolean;
  label: string;
  detail?: string;
}

/** The contract does not fix these shapes; render via formatAddress/formatHours. */
export type LooseText =
  string | Record<string, unknown> | unknown[] | null | undefined;

export interface PickupBranch {
  shopId: string;
  name: string;
  warehouseId: string | null;
  enabled: boolean;
  address: PickupAddress | null;
  addressVerifiedAt: string | null;
  hours: HoursRow[];
  instructions: string | null;
  windowMinutes: number | null;
  state: BranchState;
  checks: BranchCheck[];
  counts: { approved: number; eligible: number };
  openOrders: { unpaid: number; paid: number };
}

export interface TenantPickupOverview {
  vendor: { enabled: boolean; enabledBranchCount: number; branchCount: number };
  branches: PickupBranch[];
}

export interface VariantRow {
  variantKey: string;
  subProductId: string;
  sizeId: string;
  packQty: number;
  productName: string;
  sizeLabel: string;
  packLabel: string;
  posPriceMinor: number | null;
  shelf: {
    priceMinor: number;
    verifiedAt: string | null;
    source: ShelfSource | string;
  } | null;
  pickupPriceMinor: number | null;
  vendorPayoutMinor: number | null;
  feeEstimateMinor: number | null;
  marginMinor: number | null;
  commissionMinor: number | null;
  cappedByShelf: boolean;
  agreement: AgreementView | null;
  stock: number | null;
  approval: ApprovalStatus;
  eligible: boolean;
  reasons: ReasonCode[];
}

export interface VariantPage {
  rows: VariantRow[];
  total: number;
  page: number;
  limit: number;
}

export interface PricingTerms {
  model: PricingModel;
  ratePct?: number;
  fixedMinor?: number;
  tradeMinor?: number;
  markupMinor?: number;
}

export interface PricingPreview {
  pickupPriceMinor: number | null;
  shelfPriceMinor: number | null;
  vendorPayoutMinor: number | null;
  commissionMinor: number | null;
  feeEstimateMinor: number | null;
  netMarginMinor: number | null;
  minMarginMinor: number;
  cappedByShelf: boolean;
  eligible: boolean;
  reasons: ReasonCode[];
}

export interface AuditRow {
  id: string;
  at: string;
  action: string;
  actor: { id: string | null; name: string | null; role: string | null } | null;
  shopId: string | null;
  variantKey: string | null;
  reason: string | null;
  before: unknown;
  after: unknown;
  /** AuditLog result; failures (e.g. denied access, failed enable) are shown. */
  result?: 'success' | 'failure' | string | null;
}

export interface AuditPage {
  rows: AuditRow[];
  nextBefore: string | null;
}

export type ReconciliationStatus =
  | 'awaiting_payment'
  | 'paid_uncollected'
  | 'collected'
  | 'refunded'
  | 'cancelled'
  | 'suspense';

export type ReconciliationFlag =
  | 'out_of_balance'
  | 'missing_sale'
  | 'missing_stock'
  | 'duplicate_commission'
  | 'suspense_open'
  | 'fee_unknown'
  | 'uncollected_overdue'
  | 'journal_missing';

export interface ReconciliationRow {
  reservationId: string;
  number: string;
  reference: string | null;
  tenantName: string;
  branchName: string;
  provider: string | null;
  state: string;
  customerPaidMinor: number | null;
  vendorPayoutMinor: number | null;
  providerFeeMinor: number | null;
  marginMinor: number | null;
  links: {
    sale: string | null;
    stock: string | null;
    commission: string | null;
  };
  ledger: 'balanced' | 'out_of_balance' | 'suspense';
  flag: ReconciliationFlag | null;
  createdAt: string;
  verifiedAt: string | null;
  collectedAt: string | null;
  agreementVersion: number | null;
}

export interface ReconciliationTotals {
  customerPaidMinor: number;
  vendorPayoutMinor: number;
  commissionMinor: number;
  knownFeesMinor: number;
  unknownFeeCount: number;
  netMarginMinor: number;
  netMarginIsEstimate: boolean;
  refundsMinor: number;
  count: number;
}

export interface ReconciliationException {
  flag: ReconciliationFlag;
  reservationId: string | null;
  suspenseId: string | null;
  detail: string;
}

export interface ReconciliationPage {
  totals: ReconciliationTotals;
  rows: ReconciliationRow[];
  exceptions: ReconciliationException[];
  total: number;
  page: number;
  limit: number;
}

export interface DisableResult {
  unpaid: number;
  paid: number;
  awaitingPayment: number;
  branch?: PickupBranch;
}
