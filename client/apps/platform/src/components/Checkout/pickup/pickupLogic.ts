/**
 * Inspect & Pay at Pickup — storefront pure logic (C1/C2).
 *
 * Contract: docs/superpowers/specs/RESUME-inspect-pay-pickup.md §3.2 + §3.4.
 * Everything here is side-effect free so it can be unit-tested
 * (vitest.pickup.config.ts). Money is integer kobo (`*Minor`), NGN only.
 *
 * The storefront never takes payment for a pickup reservation: the customer
 * pays at the till by a DrinksHarbour QR/link the POS issues. Nothing in this
 * folder may call a payment endpoint.
 */

// ─── Flag ─────────────────────────────────────────────────────────────────────

/** Client flag. Default OFF: nothing renders, pickup routes 404. */
export function isPickupEnabled(env: Record<string, string | undefined> = readEnv()): boolean {
  return env.NEXT_PUBLIC_PICKUP_ENABLED === 'true';
}

// Next inlines `process.env.NEXT_PUBLIC_*` only for literal member access,
// so read it literally here (a dynamic key would always be undefined in the
// browser bundle).
function readEnv(): Record<string, string | undefined> {
  return { NEXT_PUBLIC_PICKUP_ENABLED: process.env.NEXT_PUBLIC_PICKUP_ENABLED };
}

// ─── Types (contract §3.4) ────────────────────────────────────────────────────

export type PickupState =
  | 'reserved_unconfirmed'
  | 'confirmed_held'
  | 'awaiting_payment'
  | 'paid'
  | 'paid_uncollected'
  | 'handed_over'
  | 'collected'
  | 'declined'
  | 'cancelled'
  | 'expired_unpaid'
  | 'refund_pending'
  | 'refunded';

export interface PickupLine {
  lineId: string;
  subProductId?: string;
  sizeId?: string;
  packQty?: number;
  name: string;
  sizeLabel?: string | null;
  packLabel?: string | null;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface PickupPendingRevision {
  revision: number;
  items: PickupLine[];
  totalMinor: number;
  previousTotalMinor: number;
  createdAt?: string;
}

export interface PickupBranchInfo {
  name: string;
  address?: string | null;
  hours?: string | null;
  instructions?: string | null;
}

export interface PickupReservation {
  id: string;
  number: string;
  state: PickupState | string;
  tenantName: string;
  branch: PickupBranchInfo;
  pickupWindow?: { start?: string | null; end?: string | null } | null;
  holdExpiresAt?: string | null;
  confirmDeadline?: string | null;
  items: PickupLine[];
  totalMinor: number;
  currency: 'NGN' | string;
  revision: number;
  pendingRevision: PickupPendingRevision | null;
  payment: { state: string; expiresAt?: string | null } | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EligibilityItem {
  subProductId: string;
  sizeId: string;
  packQty: number;
  quantity: number;
}

export interface EligibleBranch {
  tenantId: string;
  shopId: string;
  tenantName: string;
  name: string;
  address?: string | null;
  hours?: string | null;
  totalMinor: number;
}

export interface EligibilityResult {
  eligible: boolean;
  branches: EligibleBranch[];
  ineligibleItems: { index: number; reason: string }[];
}

export interface PickupCode {
  qrPayload: string;
  backupCode: string;
  qrSvg: string;
}

// ─── C1: cart → eligibility items ─────────────────────────────────────────────

/** The subset of a CartContext line this feature reads. */
export interface PickupCartLine {
  selectedSubProductId?: string | null;
  selectedSizeId?: string | null;
  /** Cart lines carry no pack variant today; default 1 (contract §3.4). */
  packQty?: number | null;
  quantity?: number | null;
}

/**
 * Build `/eligibility` items from cart lines. Returns `null` when ANY line
 * cannot be identified (no subProductId/sizeId) — pickup needs the whole
 * basket at one branch, so an unidentifiable line means "don't offer pickup"
 * rather than "ask about the rest".
 */
export function cartToEligibilityItems(lines: readonly PickupCartLine[]): EligibilityItem[] | null {
  if (!lines.length) return null;
  const items: EligibilityItem[] = [];
  for (const line of lines) {
    const subProductId = (line.selectedSubProductId || '').trim();
    const sizeId = (line.selectedSizeId || '').trim();
    if (!subProductId || !sizeId) return null;
    const quantity = Math.floor(Number(line.quantity ?? 1));
    const packQty = Math.floor(Number(line.packQty ?? 1));
    items.push({
      subProductId,
      sizeId,
      packQty: Number.isFinite(packQty) && packQty >= 1 ? packQty : 1,
      quantity: Number.isFinite(quantity) && quantity >= 1 ? quantity : 1,
    });
  }
  return items;
}

/** Stable key so the eligibility request only re-runs when the basket changes. */
export function eligibilityKey(items: readonly EligibilityItem[] | null): string {
  if (!items) return '';
  return items.map((i) => `${i.subProductId}:${i.sizeId}:${i.packQty}x${i.quantity}`).join('|');
}

/**
 * Branches the customer may pick. The server only returns branches where the
 * WHOLE basket qualifies; we additionally drop malformed rows and, on a tenant
 * storefront, every branch that is not that tenant's (never show another
 * vendor's branch on a vendor's own site).
 */
export function selectableBranches(result: EligibilityResult | null | undefined, tenantId?: string | null): EligibleBranch[] {
  if (!result || result.eligible !== true || !Array.isArray(result.branches)) return [];
  return result.branches.filter((b) =>
    b && typeof b.shopId === 'string' && b.shopId && typeof b.tenantId === 'string' && b.tenantId
    && Number.isInteger(b.totalMinor) && b.totalMinor >= 0
    && (!tenantId || b.tenantId === tenantId));
}

export const branchKey = (b: Pick<EligibleBranch, 'tenantId' | 'shopId'>) => `${b.tenantId}:${b.shopId}`;

// ─── Money ────────────────────────────────────────────────────────────────────

const wholeNaira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fractionalNaira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Integer kobo → "₦20,000" (or "₦20,000.50" when there are kobo). */
export function formatMinor(minor: number | null | undefined): string {
  if (typeof minor !== 'number' || !Number.isFinite(minor)) return '—';
  const kobo = Math.round(minor);
  return (kobo % 100 === 0 ? wholeNaira : fractionalNaira).format(kobo / 100);
}

// ─── States ───────────────────────────────────────────────────────────────────

export type PickupTone = 'neutral' | 'warning' | 'info' | 'success' | 'danger' | 'review';

export interface StateMeta {
  label: string;
  /** One-sentence customer explanation. */
  detail: string;
  tone: PickupTone;
  terminal: boolean;
}

export const STATE_META: Record<PickupState, StateMeta> = {
  reserved_unconfirmed: { label: 'Waiting for the shop', detail: 'The shop is checking your items. Nothing has been charged.', tone: 'warning', terminal: false },
  confirmed_held: { label: 'Ready for pickup', detail: 'Your items are set aside. Show your reservation code at the counter, inspect, then pay in store.', tone: 'info', terminal: false },
  awaiting_payment: { label: 'Paying at the counter', detail: 'The shop has shown you a DrinksHarbour payment QR or link. Pay there — not on this page.', tone: 'info', terminal: false },
  paid: { label: 'Paid — ready to hand over', detail: 'Payment verified. The shop will hand over your items.', tone: 'success', terminal: false },
  paid_uncollected: { label: 'Paid — awaiting collection', detail: 'Payment verified but the items were not collected. The shop or DrinksHarbour will contact you about collection or a refund.', tone: 'warning', terminal: false },
  handed_over: { label: 'Handed over', detail: 'Your items have been handed over.', tone: 'success', terminal: false },
  collected: { label: 'Collected', detail: 'Collected. Enjoy!', tone: 'success', terminal: true },
  declined: { label: 'Shop could not hold this order', detail: 'The shop could not confirm this reservation. Nothing was charged.', tone: 'neutral', terminal: true },
  cancelled: { label: 'Cancelled', detail: 'This reservation was cancelled. Nothing was charged.', tone: 'neutral', terminal: true },
  expired_unpaid: { label: 'Expired', detail: 'The pickup window ended before payment. Nothing was charged.', tone: 'neutral', terminal: true },
  refund_pending: { label: 'Refund in progress', detail: 'A refund has been approved and is being processed.', tone: 'review', terminal: false },
  refunded: { label: 'Refunded', detail: 'Your payment was refunded.', tone: 'neutral', terminal: true },
};

const UNKNOWN_META: StateMeta = { label: 'Status unavailable', detail: 'We could not read the status of this reservation. Please refresh.', tone: 'neutral', terminal: false };

export function stateMeta(state: string | null | undefined): StateMeta {
  return (state && (STATE_META as Record<string, StateMeta>)[state]) || UNKNOWN_META;
}

export const TONE_CLASSES: Record<PickupTone, string> = {
  neutral: 'border-gray-200 bg-gray-100 text-gray-600',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  danger: 'border-red-200 bg-red-50 text-red-800',
  review: 'border-purple-200 bg-purple-50 text-purple-800',
};

export interface AllowedActions {
  /** Request/regenerate the reservation code (QR + backup). */
  showCode: boolean;
  /** Free cancellation. Never while a payment attempt may be live. */
  cancel: boolean;
  /** Accept / reject a branch-proposed revision. */
  reviewRevision: boolean;
}

// Mirrors server/services/pickup/reservations.js CODE_STATES / CANCELLABLE.
const CODE_STATES: ReadonlySet<string> = new Set(['confirmed_held', 'awaiting_payment', 'paid', 'paid_uncollected']);
const CANCELLABLE: ReadonlySet<string> = new Set(['reserved_unconfirmed', 'confirmed_held', 'awaiting_payment']);
const REVISABLE: ReadonlySet<string> = new Set(['confirmed_held', 'awaiting_payment']);

/**
 * What the customer may do — mirrors the server's state sets:
 * - code from shop confirmation until collection (confirmed/awaiting
 *   payment/paid/paid-uncollected — the till needs it to hand over);
 * - cancel while unpaid; a live counter payment link makes the server
 *   answer 409 `PAYMENT_IN_PROGRESS` (shown via `errorCopy`);
 * - revision review only when the server sent a `pendingRevision`.
 */
export function allowedActions(r: Pick<PickupReservation, 'state' | 'pendingRevision'> | null | undefined): AllowedActions {
  if (!r) return { showCode: false, cancel: false, reviewRevision: false };
  const state = String(r.state);
  return {
    showCode: CODE_STATES.has(state),
    cancel: CANCELLABLE.has(state),
    reviewRevision: REVISABLE.has(state) && !!r.pendingRevision,
  };
}

// ─── Revision diff (C4 inside C2) ─────────────────────────────────────────────

export interface RevisionLineChange {
  lineId: string;
  name: string;
  sizeLabel?: string | null;
  packLabel?: string | null;
  oldQuantity: number;
  newQuantity: number;
  oldLineTotalMinor: number;
  newLineTotalMinor: number;
  kind: 'removed' | 'reduced' | 'unchanged' | 'changed';
}

export interface RevisionDiff {
  revision: number;
  oldTotalMinor: number;
  newTotalMinor: number;
  /** newTotal − oldTotal (negative = cheaper). */
  deltaMinor: number;
  lines: RevisionLineChange[];
}

/**
 * Old vs new for a pending revision. The old total is the reservation's
 * current total; `previousTotalMinor` from the server wins when present
 * (it is what the customer agreed to). Lines are matched by `lineId`;
 * lines missing from the revision are "removed".
 */
export function revisionDiff(r: Pick<PickupReservation, 'items' | 'totalMinor' | 'pendingRevision'>): RevisionDiff | null {
  const rev = r.pendingRevision;
  if (!rev) return null;
  const oldTotalMinor = Number.isInteger(rev.previousTotalMinor) ? rev.previousTotalMinor : r.totalMinor;
  const newById = new Map(rev.items.map((l) => [l.lineId, l]));
  const lines: RevisionLineChange[] = r.items.map((old) => {
    const next = newById.get(old.lineId);
    const newQuantity = next ? next.quantity : 0;
    const newLineTotalMinor = next ? next.lineTotalMinor : 0;
    let kind: RevisionLineChange['kind'] = 'unchanged';
    if (!next || newQuantity <= 0) kind = 'removed';
    else if (newQuantity < old.quantity) kind = 'reduced';
    else if (newQuantity !== old.quantity || newLineTotalMinor !== old.lineTotalMinor) kind = 'changed';
    return {
      lineId: old.lineId, name: old.name, sizeLabel: old.sizeLabel, packLabel: old.packLabel,
      oldQuantity: old.quantity, newQuantity,
      oldLineTotalMinor: old.lineTotalMinor, newLineTotalMinor, kind,
    };
  });
  // Lines only in the revision (should not happen — revisions reduce only).
  for (const next of rev.items) {
    if (!r.items.some((o) => o.lineId === next.lineId)) {
      lines.push({
        lineId: next.lineId, name: next.name, sizeLabel: next.sizeLabel, packLabel: next.packLabel,
        oldQuantity: 0, newQuantity: next.quantity, oldLineTotalMinor: 0,
        newLineTotalMinor: next.lineTotalMinor, kind: 'changed',
      });
    }
  }
  return { revision: rev.revision, oldTotalMinor, newTotalMinor: rev.totalMinor, deltaMinor: rev.totalMinor - oldTotalMinor, lines };
}

// ─── QR rendering ─────────────────────────────────────────────────────────────

/**
 * Server-rendered QR SVG → `data:` URI for an `<img>`. An SVG loaded through
 * `<img>` cannot run script or load external resources, so this is safe even
 * if the payload were hostile; we never inject it into the DOM. Returns null
 * for anything that is not an SVG document.
 */
export function qrSvgDataUri(svg: string | null | undefined): string | null {
  if (typeof svg !== 'string') return null;
  const trimmed = svg.trim();
  if (!/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(trimmed) || !/<\/svg>\s*$/i.test(trimmed)) return null;
  return `data:image/svg+xml;base64,${toBase64Utf8(trimmed)}`;
}

function toBase64Utf8(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

// ─── Dates ────────────────────────────────────────────────────────────────────

const dayTime = new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
const timeOnly = new Intl.DateTimeFormat('en-NG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });

export function formatWhen(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : dayTime.format(d);
}

export function formatWindow(w: PickupReservation['pickupWindow']): string | null {
  const start = w?.start ? new Date(w.start) : null;
  const end = w?.end ? new Date(w.end) : null;
  if (!start || Number.isNaN(start.getTime())) return null;
  if (!end || Number.isNaN(end.getTime())) return dayTime.format(start);
  return `${dayTime.format(start)} – ${timeOnly.format(end)}`;
}

// ─── Errors ───────────────────────────────────────────────────────────────────

/** Plain customer copy for known error codes; never exposes margin/payout reasons. */
export function errorCopy(code: string | undefined, fallback?: string): string {
  switch (code) {
    case 'PICKUP_NOT_ELIGIBLE': // 422 on create recheck {reasons, ineligibleItems}
      return 'Pickup is no longer available for this basket. You can still choose delivery.';
    case 'NOT_FOUND':
      return 'We could not find this reservation.';
    case 'INVALID_STATE':
      return 'This reservation has changed. Refresh to see its latest status.';
    case 'PAYMENT_IN_PROGRESS':
      return 'A payment is in progress at the counter. Wait for it to finish before cancelling.';
    case 'PICKUP_CODES_NOT_CONFIGURED':
    case 'CODE_GENERATION_FAILED':
      return 'We could not make a pickup code right now. Please try again shortly.';
    case 'RATE_LIMITED':
      return 'Too many requests. Please wait a moment and try again.';
    case 'FORBIDDEN':
      return 'Sign in with a customer account to reserve for pickup.';
    default:
      return fallback && fallback.length < 200 ? fallback : 'Something went wrong. Please try again.';
  }
}

// ─── List ─────────────────────────────────────────────────────────────────────

/**
 * `GET /reservations/mine` → bare array, newest first (server sorts). Rows
 * without an id are dropped; a non-array answer is an empty list.
 */
export function normaliseMine(data: unknown): PickupReservation[] {
  if (!Array.isArray(data)) return [];
  return (data as PickupReservation[]).filter((r) => r && typeof r.id === 'string' && r.id);
}
