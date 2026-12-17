import { describe, expect, it, vi } from 'vitest';
import { pickupFlagOn } from './flag';
import {
  formatCountdown,
  formatMinor,
  formatWindow,
  isOverdue,
  remainingMs,
} from './format';
import { createLookupGate, isLookupCandidate, normaliseCode } from './lookup';
import { checkRevision, initialDraft, stepQuantity } from './revision';
import { PickupApiError, PickupNetworkError, pickupRequest } from './api';
import type { ReservationLine } from './types';

describe('flag', () => {
  it('is on only for the exact string "true"', () => {
    expect(pickupFlagOn('true')).toBe(true);
    for (const v of [undefined, null, '', 'false', 'TRUE', '1'])
      expect(pickupFlagOn(v)).toBe(false);
  });
});

describe('money', () => {
  it('formats kobo as naira', () => {
    expect(formatMinor(2_000_000)).toBe('₦20,000');
    expect(formatMinor(2_000_050)).toBe('₦20,000.50');
    expect(formatMinor(5)).toBe('₦0.05');
    expect(formatMinor(-150_000)).toBe('-₦1,500');
    expect(formatMinor(0)).toBe('₦0');
    expect(formatMinor(12.5)).toBe('—');
    expect(formatMinor(NaN)).toBe('—');
    expect(formatMinor(null)).toBe('—');
  });
});

describe('countdown', () => {
  it('counts down and never goes negative', () => {
    const now = Date.parse('2026-12-14T10:00:00Z');
    expect(remainingMs('2026-12-14T10:15:00Z', now)).toBe(15 * 60_000);
    expect(remainingMs('2026-12-14T09:00:00Z', now)).toBe(0);
    expect(remainingMs(null, now)).toBe(0);
    expect(remainingMs('nope', now)).toBe(0);
    expect(formatCountdown(15 * 60_000)).toBe('15:00');
    expect(formatCountdown(899_001)).toBe('15:00');
    expect(formatCountdown(59_000)).toBe('0:59');
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(3_723_000)).toBe('1:02:03');
  });

  it('formats windows and overdue', () => {
    const now = new Date(2026, 11, 14, 9, 0);
    const start = new Date(2026, 11, 14, 10, 0).toISOString();
    const end = new Date(2026, 11, 14, 19, 0).toISOString();
    expect(formatWindow({ start, end }, now)).toBe('Today 10:00–19:00');
    expect(formatWindow(null, now)).toBe('—');
    expect(isOverdue({ end }, Date.parse(end) + 1)).toBe(true);
    expect(isOverdue({ end }, Date.parse(end) - 1)).toBe(false);
  });
});

describe('lookup', () => {
  it('normalises backup codes and keeps QR payloads', () => {
    expect(normaliseCode(' 7kq4 2m9x ')).toBe('7KQ4-2M9X');
    expect(normaliseCode('7kq4-2m9x')).toBe('7KQ4-2M9X');
    expect(normaliseCode('7KQ42M9X')).toBe('7KQ4-2M9X');
    expect(normaliseCode(' dhr1.AbC_xyz ')).toBe('dhr1.AbC_xyz');
    expect(normaliseCode('DHR1.AbC')).toBe('dhr1.AbC');
    expect(normaliseCode('https://pay.example/x')).toBe(
      'https://pay.example/x'
    );
    expect(isLookupCandidate('ab')).toBe(false);
    expect(isLookupCandidate('7KQ4-2M9X')).toBe(true);
  });

  it('debounces repeated decodes: one lookup in flight, same code dropped within the window', () => {
    const gate = createLookupGate(3000);
    expect(gate.tryBegin('A', 0)).toBe(true);
    // camera keeps decoding the same frame while the request runs
    for (let t = 100; t < 1000; t += 100)
      expect(gate.tryBegin('A', t)).toBe(false);
    expect(gate.tryBegin('B', 500)).toBe(false); // still in flight
    gate.end(1000);
    expect(gate.tryBegin('A', 3999)).toBe(false); // same code within window after completion
    expect(gate.tryBegin('A', 4000)).toBe(true);
    gate.end(4100);
    expect(gate.tryBegin('B', 4200)).toBe(true); // a different code is fine
    gate.end(4300);
    gate.reset();
    expect(gate.tryBegin('B', 4400)).toBe(true); // reset = "Scan again"
  });
});

const lines: ReservationLine[] = [
  {
    lineId: 'l1',
    subProductId: 's',
    sizeId: 'z',
    packQty: 1,
    name: 'Wine',
    sizeLabel: '75cl',
    packLabel: '',
    quantity: 2,
    unitPriceMinor: 1_000_000,
    lineTotalMinor: 2_000_000,
  },
  {
    lineId: 'l2',
    subProductId: 's2',
    sizeId: 'z2',
    packQty: 6,
    name: 'Gin',
    sizeLabel: '70cl',
    packLabel: '6-pack',
    quantity: 1,
    unitPriceMinor: 500_000,
    lineTotalMinor: 500_000,
  },
];

describe('revision (reduce only)', () => {
  it('steppers clamp to [0, reserved]', () => {
    let d = initialDraft(lines);
    d = stepQuantity(lines, d, 'l1', +5);
    expect(d.l1).toBe(2);
    d = stepQuantity(lines, d, 'l1', -1);
    expect(d.l1).toBe(1);
    d = stepQuantity(lines, d, 'l2', -9);
    expect(d.l2).toBe(0);
    expect(stepQuantity(lines, d, 'nope', 1)).toBe(d);
  });

  it('accepts a reduction and sends every line', () => {
    const c = checkRevision(lines, { l1: 1, l2: 1 });
    expect(c.ok).toBe(true);
    expect(c.lines).toEqual([
      { lineId: 'l1', quantity: 1 },
      { lineId: 'l2', quantity: 1 },
    ]);
    expect(c.estimatedTotalMinor).toBe(1_500_000);
  });

  it('rejects increases, unknown lines, no-change and remove-all', () => {
    expect(checkRevision(lines, { l1: 3, l2: 1 }).ok).toBe(false);
    expect(checkRevision(lines, { l1: 1, l2: 1, l9: 1 }).ok).toBe(false);
    expect(checkRevision(lines, initialDraft(lines)).ok).toBe(false);
    expect(checkRevision(lines, { l1: 0, l2: 0 }).ok).toBe(false);
    expect(checkRevision(lines, { l1: 1.5, l2: 1 }).ok).toBe(false);
    expect(checkRevision(lines, { l1: -1, l2: 1 }).ok).toBe(false);
  });
});

describe('pickupRequest', () => {
  const res = (status: number, body: unknown) =>
    ({
      ok: status < 400,
      status,
      json: async () => body,
    }) as unknown as Response;

  it('returns data and sends bearer + shopId', async () => {
    const fetchImpl = vi.fn(async () =>
      res(200, { success: true, data: { ok: 1 } })
    );
    await expect(
      pickupRequest('tok', '/orders?tab=ready', { shopId: 'shop1', fetchImpl })
    ).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toMatch(/\/api\/pos\/pickup\/orders\?tab=ready&shopId=shop1$/);
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer tok'
    );
  });

  it('keeps code, status and extra fields on errors', async () => {
    const fetchImpl = vi.fn(async () =>
      res(422, {
        success: false,
        code: 'PRICE_CHECK_FAILED',
        message: 'no',
        reasons: ['above_shelf'],
      })
    );
    const error = (await pickupRequest('t', '/x', { fetchImpl }).catch(
      (e: unknown) => e
    )) as PickupApiError;
    expect(error).toBeInstanceOf(PickupApiError);
    expect(error.code).toBe('PRICE_CHECK_FAILED');
    expect(error.status).toBe(422);
    expect(error.details).toEqual({ reasons: ['above_shelf'] });
    expect(error.reasons).toEqual(['above_shelf']);
  });

  it('turns a fetch failure into a network error', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(
      pickupRequest('t', '/x', { fetchImpl })
    ).rejects.toBeInstanceOf(PickupNetworkError);
  });
});
