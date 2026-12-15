// Shapes for the POS side of "Inspect & Pay at Pickup".
// Source of truth: docs/superpowers/specs/RESUME-inspect-pay-pickup.md §3.3 + §3.4.
// Money is integer kobo (`*Minor`). The till never sees customer email, phone or
// last name — `firstName` is the only customer field (D10).

export const RESERVATION_STATES = [
  'reserved_unconfirmed',
  'confirmed_held',
  'awaiting_payment',
  'paid',
  'paid_uncollected',
  'handed_over',
  'collected',
  'declined',
  'cancelled',
  'expired_unpaid',
  'refund_pending',
  'refunded',
] as const;
export type ReservationState = (typeof RESERVATION_STATES)[number];

export const ATTEMPT_STATES = [
  'pending',
  'verified',
  'failed',
  'expired',
  'superseded',
  'uncertain',
  'mismatch',
] as const;
export type AttemptState = (typeof ATTEMPT_STATES)[number];
/** `GET …/payment-status` adds `none` (no attempt issued yet). */
export type PaymentStatusState = AttemptState | 'none';

export const QUEUE_TABS = [
  'needs_confirmation',
  'ready',
  'awaiting_payment',
  'paid',
  'history',
] as const;
export type QueueTab = (typeof QUEUE_TABS)[number];

export type PickupWindow = { start: string; end: string };

export type ReservationLine = {
  lineId: string;
  subProductId: string;
  sizeId: string;
  packQty: number;
  name: string;
  sizeLabel: string;
  packLabel: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
};

export type PendingRevision = {
  revision: number;
  items: ReservationLine[];
  totalMinor: number;
  previousTotalMinor: number;
  createdAt: string;
};

export type PaymentAttempt = {
  id: string;
  reference: string;
  checkoutUrl: string;
  amountMinor: number;
  currency: string;
  expiresAt: string;
  state: AttemptState;
};

export type PosReservation = {
  id: string;
  number: string;
  state: ReservationState;
  tenantName: string;
  branch: {
    name: string;
    address: string;
    hours: unknown;
    instructions: string;
  };
  pickupWindow: PickupWindow;
  holdExpiresAt: string | null;
  confirmDeadline: string | null;
  items: ReservationLine[];
  totalMinor: number;
  currency: 'NGN';
  revision: number;
  pendingRevision: PendingRevision | null;
  payment: { state: AttemptState; expiresAt: string } | null;
  createdAt: string;
  updatedAt: string;
  firstName: string;
  sale: { id: string; number: string } | null;
  activeAttempt: PaymentAttempt | null;
  events: { type: string; at: string; actorRole: string | null }[];
};

export type QueueRow = {
  id: string;
  number: string;
  firstName: string;
  pickupWindow: PickupWindow;
  itemCount: number;
  totalMinor: number;
  state: ReservationState;
  note?: string | null;
};

export type QueueResponse = {
  counts: Record<QueueTab, number>;
  orders: QueueRow[];
};

export type PaymentStatus = {
  state: PaymentStatusState;
  reservationState: ReservationState;
  attempt: PaymentAttempt | null;
  sale: { id: string; number: string } | null;
  suspense: SuspenseItem[];
};

export type DeclineReason =
  'out_of_stock' | 'damaged_stock' | 'price_differs' | 'shop_closing' | 'other';

export type PaymentChannel = 'qr' | 'sms' | 'whatsapp';

export type SuspenseItem = {
  id: string;
  kind: string;
  state: string;
  amountMinor: number | null;
  currency: string | null;
  detail: string | null;
  createdAt: string;
};
