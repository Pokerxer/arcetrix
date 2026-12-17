// Error code → cashier-facing text, reservation/payment state → chip label + tone,
// and lookup result → scan card (P8). All pure.

import { PickupApiError, PickupNetworkError } from './api';
import type {
  PaymentStatusState,
  PosReservation,
  ReservationState,
} from './types';

export type Tone =
  'neutral' | 'warning' | 'info' | 'success' | 'danger' | 'review' | 'brand';

export const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'border-gray-200 bg-gray-100 text-gray-600',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  danger: 'border-red-200 bg-red-50 text-red-800',
  review: 'border-purple-200 bg-purple-50 text-purple-800',
  brand: 'border-[#b20202]/20 bg-[#b20202]/10 text-[#b20202]',
};

export type PickupMessage = { title: string; body: string; tone: Tone };

export const ERROR_MESSAGES: Record<string, PickupMessage> = {
  PICKUP_CODE_NOT_RECOGNISED: {
    title: 'Code not recognised at this shop',
    body: 'Check the backup code, or ask the customer to refresh their confirmation page.',
    tone: 'danger',
  },
  PAYMENT_QR_SCANNED: {
    title: "That's a payment code",
    body: "Scan the customer's RESERVATION code instead.",
    tone: 'warning',
  },
  LOOKUP_LOCKED: {
    title: 'Code entry locked',
    body: 'Too many unrecognised codes. Typed codes are locked for a while; scanning the QR still works. A manager has been notified.',
    tone: 'danger',
  },
  PREVIOUS_ATTEMPT_UNCERTAIN: {
    title: 'Checking the previous payment',
    body: 'The last payment may still complete. A new payment code can be issued once the provider confirms it cannot.',
    tone: 'warning',
  },
  PRICE_CHECK_FAILED: {
    title: "Price check failed — don't charge",
    body: 'This order can no longer be charged at the reserved price. Offer the customer free cancellation.',
    tone: 'danger',
  },
  REVISION_PENDING: {
    title: 'Waiting for the customer',
    body: 'A change (fewer items, or a lower price because the shelf price dropped) is waiting for the customer to accept. Payment can start once they do.',
    tone: 'warning',
  },
  PAYMENT_PROVIDER_NOT_CONFIGURED: {
    title: 'Payments unavailable',
    body: "Payment isn't set up for pickup yet. Don't take payment another way.",
    tone: 'neutral',
  },
  REVISION_CHECK_FAILED: {
    title: "Change can't be made",
    body: 'The changed order failed the stock or price check. Keep the original order or cancel it free.',
    tone: 'danger',
  },
  // Backend part 2 (server/services/pickup/pos.js) codes.
  POS_TOKEN_REQUIRED: {
    title: 'Signed out',
    body: 'Pickup orders need a till sign-in. Sign in to the POS again.',
    tone: 'danger',
  },
  SHOP_MISMATCH: {
    title: 'Wrong shop selected',
    body: 'Your till session is open at a different shop. Switch to that shop, or open a session here.',
    tone: 'danger',
  },
  NO_OPEN_SESSION: {
    title: 'No till session open',
    body: 'Open a till session at this shop to handle pickup orders.',
    tone: 'warning',
  },
  NOT_A_PICKUP_BRANCH: {
    title: "Pickup isn't on for this shop",
    body: 'This register is not a pickup branch. DrinksHarbour enables pickup per shop.',
    tone: 'neutral',
  },
  INSUFFICIENT_STOCK: {
    title: 'Not enough stock',
    body: 'There is not enough stock at this shop to set the order aside. Decline it with the reason "Out of stock".',
    tone: 'danger',
  },
  PAYMENT_IN_PROGRESS: {
    title: 'Payment in progress',
    body: 'A payment is in progress for this order. Wait for it to finish or expire before cancelling.',
    tone: 'warning',
  },
  PAYMENT_UNDER_REVIEW: {
    title: 'Payment under review — do not hand over',
    body: 'A payment for this order is held for reconciliation. No new payment code can be issued. Finance will resolve it.',
    tone: 'review',
  },
  PAYMENT_PROVIDER_ERROR: {
    title: "Couldn't create the payment code",
    body: "The payment provider didn't respond. Try again. Don't take payment another way.",
    tone: 'danger',
  },
  PICKUP_CODES_NOT_CONFIGURED: {
    title: 'Pickup codes unavailable',
    body: "Pickup codes aren't set up on the server yet. Contact DrinksHarbour support.",
    tone: 'neutral',
  },
  TOO_MANY_OPEN_RESERVATIONS: {
    title: 'Too many open reservations',
    body: 'This customer already has the maximum number of open pickup reservations.',
    tone: 'warning',
  },
  RATE_LIMITED: {
    title: 'Too many requests',
    body: 'Too many requests — wait a moment, then try again.',
    tone: 'warning',
  },
  INVALID_STATE: {
    title: 'This order changed',
    body: 'Refresh the order and try again.',
    tone: 'warning',
  },
};

const OFFLINE_MESSAGE: PickupMessage = {
  title: "You're offline",
  body: "Pickup lookups and payments need a connection. Don't hand over goods or take payment another way.",
  tone: 'neutral',
};

export function messageForError(error: unknown): PickupMessage {
  if (error instanceof PickupNetworkError) return OFFLINE_MESSAGE;
  if (error instanceof PickupApiError) {
    if (error.code && ERROR_MESSAGES[error.code])
      return ERROR_MESSAGES[error.code];
    if (error.status === 429) return ERROR_MESSAGES.RATE_LIMITED;
    if (error.status === 401) {
      return {
        title: 'Signed out',
        body: 'Your till session has ended. Sign in again.',
        tone: 'danger',
      };
    }
    if (error.status === 403) {
      return {
        title: 'Not allowed',
        body: error.message || 'You are not allowed to do this at this shop.',
        tone: 'danger',
      };
    }
    return {
      title: 'Something went wrong',
      body: error.message,
      tone: 'danger',
    };
  }
  return {
    title: 'Something went wrong',
    body: error instanceof Error ? error.message : 'Try again.',
    tone: 'danger',
  };
}

const REASON_TEXT: Record<string, string> = {
  vendor_off: 'Pickup is off for this vendor',
  branch_off: 'Pickup is off for this shop',
  not_approved: 'An item is not approved for pickup',
  paused: 'An item is paused for pickup',
  shelf_unverified: 'Shelf price not verified',
  above_shelf: 'Pickup price is above the shelf price',
  margin_below_min: 'Margin below the minimum',
  promotion_mismatch: "A shelf promotion can't be honoured on pickup terms",
  insufficient_stock: 'Not enough stock',
  lines_mismatch: "The change doesn't match this order's lines. Refresh and try again",
  quantity_increase: 'Quantities can only go down',
  empty_basket: 'Removing everything is a cancellation, not a change',
  no_change: 'Nothing was changed',
};

export function reasonText(code: string): string {
  return REASON_TEXT[code] ?? code.replace(/_/g, ' ');
}

export const STATE_META: Record<
  ReservationState,
  { label: string; tone: Tone }
> = {
  reserved_unconfirmed: { label: 'Needs confirmation', tone: 'warning' },
  confirmed_held: { label: 'Ready for pickup', tone: 'info' },
  awaiting_payment: { label: 'Waiting for payment', tone: 'info' },
  paid: { label: 'Paid — ready to hand over', tone: 'success' },
  paid_uncollected: { label: 'Paid — overdue, follow up', tone: 'warning' },
  handed_over: { label: 'Handed over', tone: 'success' },
  collected: { label: 'Collected', tone: 'success' },
  declined: { label: 'Declined', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired_unpaid: { label: 'Expired', tone: 'neutral' },
  refund_pending: { label: 'Refund pending', tone: 'review' },
  refunded: { label: 'Refunded', tone: 'neutral' },
};

export function stateMeta(state: string): { label: string; tone: Tone } {
  return (
    STATE_META[state as ReservationState] ?? {
      label: 'Status unavailable',
      tone: 'neutral',
    }
  );
}

export const PAYMENT_META: Record<PaymentStatusState, PickupMessage> = {
  none: {
    title: 'No payment code yet',
    body: 'Issue a payment code to collect payment.',
    tone: 'neutral',
  },
  pending: {
    title: 'Waiting for payment',
    body: 'Checking with the provider…',
    tone: 'info',
  },
  verified: {
    title: 'Payment verified',
    body: 'The provider confirmed the payment.',
    tone: 'success',
  },
  failed: {
    title: 'Payment failed',
    body: 'The provider declined. Nothing was taken.',
    tone: 'danger',
  },
  expired: {
    title: 'Code expired',
    body: 'This payment code has expired and can no longer be paid.',
    tone: 'neutral',
  },
  superseded: {
    title: 'Code replaced',
    body: 'This payment code was cancelled because the order changed.',
    tone: 'neutral',
  },
  uncertain: {
    title: 'Checking previous payment',
    body: 'The provider has not confirmed the result yet. Do not take payment another way.',
    tone: 'warning',
  },
  mismatch: {
    title: 'Held for reconciliation — do not hand over',
    body: 'The amount or currency received does not match this order. Finance will refund or apply it.',
    tone: 'danger',
  },
};

// ── Scan result (P8) ─────────────────────────────────────────────────────────

type ClosedKind =
  'expired' | 'cancelled' | 'declined' | 'collected' | 'refunded';

export type ScanOutcome =
  | { kind: 'open'; reservation: PosReservation }
  | {
      kind: 'invalid' | 'payment_code' | 'locked' | 'offline' | 'error';
      message: PickupMessage;
    }
  | {
      kind: ClosedKind;
      message: PickupMessage;
      number: string;
      at: string | null;
    };

/** Own-branch reservations arrive as 200 whatever the state; closed ones render as a card. */
export function outcomeForReservation(r: PosReservation): ScanOutcome {
  const at = r.updatedAt ?? null;
  const closed = (
    kind: ClosedKind,
    title: string,
    body: string,
    tone: Tone
  ): ScanOutcome => ({
    kind,
    number: r.number,
    at,
    message: { title, body, tone },
  });
  switch (r.state) {
    case 'expired_unpaid':
      return closed(
        'expired',
        `${r.number} has expired`,
        'Its items were released. The customer can reserve again online.',
        'neutral'
      );
    case 'cancelled':
      return closed(
        'cancelled',
        `${r.number} was cancelled`,
        'Nothing to collect.',
        'neutral'
      );
    case 'declined':
      return closed(
        'declined',
        `${r.number} was declined`,
        'Nothing to collect.',
        'neutral'
      );
    case 'collected':
      return closed(
        'collected',
        `${r.number} was already collected`,
        'No new sale was created.',
        'success'
      );
    case 'refund_pending':
    case 'refunded':
      return closed(
        'refunded',
        `${r.number} is being refunded`,
        'Do not hand over goods.',
        'review'
      );
    default:
      return { kind: 'open', reservation: r };
  }
}

export function outcomeForLookupError(error: unknown): ScanOutcome {
  if (error instanceof PickupNetworkError)
    return { kind: 'offline', message: OFFLINE_MESSAGE };
  if (error instanceof PickupApiError) {
    if (error.code === 'PICKUP_CODE_NOT_RECOGNISED' || error.status === 404) {
      return {
        kind: 'invalid',
        message: ERROR_MESSAGES.PICKUP_CODE_NOT_RECOGNISED,
      };
    }
    if (error.code === 'PAYMENT_QR_SCANNED')
      return {
        kind: 'payment_code',
        message: ERROR_MESSAGES.PAYMENT_QR_SCANNED,
      };
    if (error.code === 'LOOKUP_LOCKED' || error.status === 423)
      return { kind: 'locked', message: ERROR_MESSAGES.LOOKUP_LOCKED };
  }
  return { kind: 'error', message: messageForError(error) };
}
