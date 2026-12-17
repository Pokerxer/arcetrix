// Payment-status polling rules (P6). Bounded, stops on a terminal state, and
// never has two requests in flight: the next poll is scheduled only after the
// previous one settled (setTimeout chain, never setInterval).

import type {
  PaymentStatus,
  PaymentStatusState,
  ReservationState,
} from './types';

/** Attempt states after which polling the same attempt can never change the answer. */
export const TERMINAL_PAYMENT_STATES: readonly PaymentStatusState[] = [
  'none',
  'verified',
  'failed',
  'expired',
  'superseded',
  'mismatch',
];

/** Reservation states that end the payment screen regardless of attempt state. */
const RESERVATION_STOP_STATES: readonly ReservationState[] = [
  'paid',
  'paid_uncollected',
  'handed_over',
  'collected',
  'cancelled',
  'declined',
  'expired_unpaid',
  'refund_pending',
  'refunded',
];

export const POLL_DELAYS_MS = [
  2000, 2000, 3000, 3000, 5000, 5000, 8000,
] as const;
export const POLL_MAX_DELAY_MS = 10_000;
export const POLL_MAX_COUNT = 150;
/** Keep checking this long after the attempt's expiry (late provider callbacks). */
export const POLL_GRACE_AFTER_EXPIRY_MS = 2 * 60_000;
/** Absolute ceiling when the attempt has no usable expiry. */
export const POLL_MAX_DURATION_MS = 30 * 60_000;

export function pollDelayMs(
  pollIndex: number,
  state?: PaymentStatusState
): number {
  // Uncertain = provider hasn't answered; no point hammering it.
  if (state === 'uncertain') return POLL_MAX_DELAY_MS;
  if (pollIndex < 0) return POLL_DELAYS_MS[0];
  return pollIndex < POLL_DELAYS_MS.length
    ? POLL_DELAYS_MS[pollIndex]
    : POLL_MAX_DELAY_MS;
}

export function isTerminalPaymentStatus(
  status: Pick<PaymentStatus, 'state' | 'reservationState'>
): boolean {
  return (
    TERMINAL_PAYMENT_STATES.includes(status.state) ||
    RESERVATION_STOP_STATES.includes(status.reservationState)
  );
}

export type StopReason = 'terminal' | 'max_polls' | 'timeout' | null;

export function stopReason(input: {
  status: Pick<PaymentStatus, 'state' | 'reservationState'> | null;
  polls: number;
  startedAt: number;
  now: number;
  expiresAt?: string | null;
}): StopReason {
  if (input.status && isTerminalPaymentStatus(input.status)) return 'terminal';
  if (input.polls >= POLL_MAX_COUNT) return 'max_polls';
  const expiry = input.expiresAt ? Date.parse(input.expiresAt) : NaN;
  const deadline = Number.isFinite(expiry)
    ? Math.min(
        expiry + POLL_GRACE_AFTER_EXPIRY_MS,
        input.startedAt + POLL_MAX_DURATION_MS
      )
    : input.startedAt + POLL_MAX_DURATION_MS;
  if (input.now >= deadline) return 'timeout';
  return null;
}

export type Poller = { stop: () => void; readonly running: boolean };

/**
 * Runs `fetchOnce` now, then again after `pollDelayMs` until `stopReason` says
 * stop or `stop()` is called. One request at a time; each gets its own
 * AbortSignal, aborted on stop. Fetch errors are reported and polling continues
 * (with backoff) — an error is never treated as a payment result.
 */
export function startPoller(deps: {
  fetchOnce: (signal: AbortSignal) => Promise<PaymentStatus>;
  onStatus: (status: PaymentStatus) => void;
  onError?: (error: unknown) => void;
  onStop?: (reason: Exclude<StopReason, null> | 'stopped') => void;
  expiresAt?: () => string | null | undefined;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}): Poller {
  const now = deps.now ?? Date.now;
  const setTimer =
    deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer =
    deps.clearTimer ??
    ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const startedAt = now();
  let polls = 0;
  let running = true;
  let timer: unknown = null;
  let controller: AbortController | null = null;
  let last: PaymentStatus | null = null;

  const finish = (reason: Exclude<StopReason, null> | 'stopped') => {
    if (!running) return;
    running = false;
    if (timer !== null) clearTimer(timer);
    timer = null;
    controller?.abort();
    controller = null;
    deps.onStop?.(reason);
  };

  const tick = async () => {
    timer = null;
    if (!running) return;
    controller = new AbortController();
    const signal = controller.signal;
    try {
      const status = await deps.fetchOnce(signal);
      if (!running || signal.aborted) return;
      last = status;
      deps.onStatus(status);
    } catch (error) {
      if (!running || signal.aborted) return;
      deps.onError?.(error);
    } finally {
      polls += 1;
    }
    if (!running) return;
    const reason = stopReason({
      status: last,
      polls,
      startedAt,
      now: now(),
      expiresAt: deps.expiresAt?.(),
    });
    if (reason) return finish(reason);
    timer = setTimer(() => void tick(), pollDelayMs(polls - 1, last?.state));
  };

  void tick();
  return {
    stop: () => finish('stopped'),
    get running() {
      return running;
    },
  };
}
