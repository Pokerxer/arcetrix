import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  POLL_MAX_COUNT,
  POLL_MAX_DELAY_MS,
  isTerminalPaymentStatus,
  pollDelayMs,
  startPoller,
  stopReason,
} from './polling';
import type { PaymentStatus, PaymentStatusState } from './types';

const status = (
  state: PaymentStatusState,
  reservationState: PaymentStatus['reservationState'] = 'awaiting_payment'
): PaymentStatus => ({
  state,
  reservationState,
  attempt: null,
  sale: null,
  suspense: [],
});

describe('poll rules', () => {
  it('backs off and caps', () => {
    expect(pollDelayMs(0)).toBe(2000);
    expect(pollDelayMs(4)).toBe(5000);
    expect(pollDelayMs(100)).toBe(POLL_MAX_DELAY_MS);
    expect(pollDelayMs(0, 'uncertain')).toBe(POLL_MAX_DELAY_MS);
  });

  it('terminal states stop; pending/uncertain continue', () => {
    for (const s of [
      'none',
      'verified',
      'failed',
      'expired',
      'superseded',
      'mismatch',
    ] as const) {
      expect(isTerminalPaymentStatus(status(s))).toBe(true);
    }
    expect(isTerminalPaymentStatus(status('pending'))).toBe(false);
    expect(isTerminalPaymentStatus(status('uncertain'))).toBe(false);
    expect(isTerminalPaymentStatus(status('pending', 'paid'))).toBe(true);
  });

  it('stops at max polls and after expiry + grace', () => {
    const startedAt = 0;
    expect(
      stopReason({
        status: status('pending'),
        polls: POLL_MAX_COUNT,
        startedAt,
        now: 1,
      })
    ).toBe('max_polls');
    const expiresAt = new Date(60_000).toISOString();
    expect(
      stopReason({
        status: status('pending'),
        polls: 1,
        startedAt,
        now: 60_000 + 119_000,
        expiresAt,
      })
    ).toBeNull();
    expect(
      stopReason({
        status: status('pending'),
        polls: 1,
        startedAt,
        now: 60_000 + 120_000,
        expiresAt,
      })
    ).toBe('timeout');
    expect(
      stopReason({ status: null, polls: 1, startedAt, now: 30 * 60_000 })
    ).toBe('timeout');
  });
});

describe('startPoller', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('never overlaps requests and stops on a terminal state', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const answers: PaymentStatusState[] = ['pending', 'pending', 'verified'];
    let calls = 0;
    const onStop = vi.fn();
    const seen: string[] = [];
    startPoller({
      fetchOnce: async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5000)); // slower than the poll delay
        inFlight -= 1;
        return status(answers[Math.min(calls++, answers.length - 1)]);
      },
      onStatus: (s) => seen.push(s.state),
      onStop,
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(maxInFlight).toBe(1);
    expect(seen).toEqual(['pending', 'pending', 'verified']);
    expect(onStop).toHaveBeenCalledWith('terminal');
    expect(calls).toBe(3);
  });

  it('keeps polling through errors and stop() aborts the in-flight request', async () => {
    let calls = 0;
    let aborted = false;
    const onError = vi.fn();
    const poller = startPoller({
      fetchOnce: (signal) => {
        calls += 1;
        if (calls === 1) return Promise.reject(new Error('net'));
        return new Promise((_, reject) =>
          signal.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('abort'));
          })
        );
      },
      onStatus: () => {},
      onError,
    });
    await vi.advanceTimersByTimeAsync(2500);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(calls).toBe(2);
    poller.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(aborted).toBe(true);
    expect(poller.running).toBe(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toBe(2);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
