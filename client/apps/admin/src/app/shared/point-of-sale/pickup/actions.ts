// What a cashier may do with a reservation, decided from SERVER state only.
//
// Invariant (05 §"Mark paid: Nobody"): no action here moves a reservation to
// `paid` / `paid_uncollected`. Those are set only by server-side settlement after
// the payment provider verifies the charge. `collect_payment` merely issues a
// payment QR/link (→ `awaiting_payment`). The test file pins this.

import type { AttemptState, PosReservation, ReservationState } from './types';

export const PICKUP_ACTIONS = [
  'confirm',
  'decline',
  'revise',
  'collect_payment',
  'cancel',
  'handover',
  'collect',
] as const;
export type PickupAction = (typeof PICKUP_ACTIONS)[number];

/** The reservation states each action can lead to on the server (§3.1 machine). */
export const ACTION_TARGET_STATES: Record<
  PickupAction,
  readonly ReservationState[]
> = {
  confirm: ['confirmed_held'],
  decline: ['declined'],
  // A revision is only a proposal; the state stays where it is until the customer answers.
  revise: ['confirmed_held', 'awaiting_payment'],
  collect_payment: ['awaiting_payment'],
  cancel: ['cancelled'],
  handover: ['handed_over'],
  collect: ['collected'],
};

const HANDOVER_STATES: readonly ReservationState[] = [
  'paid',
  'paid_uncollected',
];
const LIVE_ATTEMPT: readonly AttemptState[] = ['pending', 'uncertain'];

export function canHandover(
  state: ReservationState | string | null | undefined
): boolean {
  return HANDOVER_STATES.includes(state as ReservationState);
}

export function canCollect(
  state: ReservationState | string | null | undefined
): boolean {
  return state === 'handed_over';
}

export const TERMINAL_RESERVATION_STATES: readonly ReservationState[] = [
  'collected',
  'declined',
  'cancelled',
  'expired_unpaid',
  'refund_pending',
  'refunded',
];

export function isTerminalReservation(
  state: ReservationState | string
): boolean {
  return TERMINAL_RESERVATION_STATES.includes(state as ReservationState);
}

type ActionInput = Pick<PosReservation, 'state' | 'pendingRevision'> & {
  activeAttempt?: Pick<
    NonNullable<PosReservation['activeAttempt']>,
    'state'
  > | null;
};

export type ActionAvailability = {
  action: PickupAction;
  enabled: boolean;
  reason?: string;
};

/**
 * Every action that is relevant in this state, with whether it is enabled and
 * why not. Offline → everything disabled (P8j).
 */
export function actionAvailability(
  r: ActionInput,
  opts: { online: boolean }
): ActionAvailability[] {
  const out: ActionAvailability[] = [];
  const pending = !!r.pendingRevision;
  const liveAttempt =
    !!r.activeAttempt && LIVE_ATTEMPT.includes(r.activeAttempt.state);
  const add = (action: PickupAction, blocked?: string | false) =>
    out.push(
      blocked
        ? { action, enabled: false, reason: blocked }
        : { action, enabled: true }
    );

  switch (r.state) {
    case 'reserved_unconfirmed':
      add('confirm');
      add('decline');
      break;
    case 'confirmed_held':
    case 'awaiting_payment':
      add(
        'collect_payment',
        pending && 'Waiting for the customer to accept the changed order.'
      );
      add('revise', pending && 'A change is already waiting for the customer.');
      add(
        'cancel',
        liveAttempt &&
          'A payment is in progress. Wait until it completes or expires.'
      );
      break;
    case 'paid':
    case 'paid_uncollected':
      add('handover');
      break;
    case 'handed_over':
      add('collect');
      break;
    default:
      break;
  }

  if (!opts.online) {
    return out.map((a) => ({
      action: a.action,
      enabled: false,
      reason: "You're offline. Reconnect to continue.",
    }));
  }
  return out;
}

export function allowedActions(
  r: ActionInput,
  opts: { online: boolean }
): PickupAction[] {
  return actionAvailability(r, opts)
    .filter((a) => a.enabled)
    .map((a) => a.action);
}
