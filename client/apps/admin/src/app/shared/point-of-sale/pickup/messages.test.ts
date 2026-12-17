import { describe, expect, it } from 'vitest';
import { PickupApiError, PickupNetworkError } from './api';
import {
  ERROR_MESSAGES,
  reasonText,
  STATE_META,
  messageForError,
  outcomeForLookupError,
  outcomeForReservation,
  stateMeta,
} from './messages';
import { RESERVATION_STATES, type PosReservation } from './types';

const err = (
  status: number,
  code: string | null,
  details: Record<string, unknown> = {}
) => new PickupApiError('server says', status, code, details);

const reservation = (state: PosReservation['state']): PosReservation => ({
  id: 'r1',
  number: 'DH-PU-00001',
  state,
  tenantName: 'T',
  branch: { name: 'B', address: '', hours: null, instructions: '' },
  pickupWindow: { start: '2026-12-14T10:00:00Z', end: '2026-12-14T12:00:00Z' },
  holdExpiresAt: null,
  confirmDeadline: null,
  items: [],
  totalMinor: 100,
  currency: 'NGN',
  revision: 1,
  pendingRevision: null,
  payment: null,
  createdAt: '',
  updatedAt: '2026-12-14T11:00:00Z',
  firstName: 'Ada',
  sale: null,
  activeAttempt: null,
  events: [],
});

describe('pickup messages', () => {
  it('has a message for every contract error code', () => {
    const codes = [
      'PICKUP_CODE_NOT_RECOGNISED',
      'PAYMENT_QR_SCANNED',
      'LOOKUP_LOCKED',
      'PREVIOUS_ATTEMPT_UNCERTAIN',
      'PRICE_CHECK_FAILED',
      'REVISION_PENDING',
      'PAYMENT_PROVIDER_NOT_CONFIGURED',
      'REVISION_CHECK_FAILED',
    ];
    for (const code of codes) {
      expect(ERROR_MESSAGES[code]?.title).toBeTruthy();
      expect(messageForError(err(400, code))).toBe(ERROR_MESSAGES[code]);
    }
  });

  it('falls back to the server message for unknown codes, and offline text for network errors', () => {
    expect(messageForError(err(500, 'X')).body).toBe('server says');
    expect(messageForError(new PickupNetworkError()).title).toMatch(/offline/i);
    expect(messageForError(err(401, null)).title).toMatch(/signed out/i);
  });

  it('every reservation state has a label; unknown states are neutral', () => {
    for (const s of RESERVATION_STATES)
      expect(STATE_META[s].label).toBeTruthy();
    expect(stateMeta('weird')).toEqual({
      label: 'Status unavailable',
      tone: 'neutral',
    });
  });

  it('lookup errors map to cards with no order data', () => {
    const invalid = outcomeForLookupError(
      err(404, 'PICKUP_CODE_NOT_RECOGNISED')
    );
    expect(invalid.kind).toBe('invalid');
    expect('number' in invalid).toBe(false);
    expect(outcomeForLookupError(err(404, null)).kind).toBe('invalid');
    expect(outcomeForLookupError(err(400, 'PAYMENT_QR_SCANNED')).kind).toBe(
      'payment_code'
    );
    expect(outcomeForLookupError(err(423, 'LOOKUP_LOCKED')).kind).toBe(
      'locked'
    );
    expect(outcomeForLookupError(new PickupNetworkError()).kind).toBe(
      'offline'
    );
    expect(outcomeForLookupError(err(500, null)).kind).toBe('error');
  });

  it('closed reservations render as a card, open ones open the detail', () => {
    expect(outcomeForReservation(reservation('collected')).kind).toBe(
      'collected'
    );
    expect(outcomeForReservation(reservation('expired_unpaid')).kind).toBe(
      'expired'
    );
    expect(outcomeForReservation(reservation('cancelled')).kind).toBe(
      'cancelled'
    );
    expect(outcomeForReservation(reservation('declined')).kind).toBe(
      'declined'
    );
    expect(outcomeForReservation(reservation('refunded')).kind).toBe(
      'refunded'
    );
    for (const s of [
      'reserved_unconfirmed',
      'confirmed_held',
      'awaiting_payment',
      'paid',
      'paid_uncollected',
      'handed_over',
    ] as const) {
      expect(outcomeForReservation(reservation(s)).kind).toBe('open');
    }
  });

  it('keeps reasons on the error', () => {
    expect(
      err(422, 'PRICE_CHECK_FAILED', { reasons: ['above_shelf'] }).reasons
    ).toEqual(['above_shelf']);
  });
  it('covers backend part 2 codes and revision reasons', () => {
    for (const [status, code] of [
      [401, 'POS_TOKEN_REQUIRED'], [403, 'SHOP_MISMATCH'], [409, 'NO_OPEN_SESSION'],
      [409, 'NOT_A_PICKUP_BRANCH'], [409, 'INSUFFICIENT_STOCK'], [409, 'PAYMENT_IN_PROGRESS'],
      [409, 'PAYMENT_UNDER_REVIEW'], [502, 'PAYMENT_PROVIDER_ERROR'], [503, 'PICKUP_CODES_NOT_CONFIGURED'], [409, 'TOO_MANY_OPEN_RESERVATIONS'], [429, 'RATE_LIMITED'],
    ] as const) {
      expect(messageForError(err(status, code))).toBe(ERROR_MESSAGES[code]);
    }
    expect(messageForError(err(429, null))).toBe(ERROR_MESSAGES.RATE_LIMITED);
    expect(messageForError(err(409, 'NO_OPEN_SESSION')).body).toMatch(/open a till session at this shop/i);
    for (const r of ['lines_mismatch', 'quantity_increase', 'empty_basket', 'no_change', 'promotion_mismatch']) {
      expect(reasonText(r)).not.toBe(r.replace(/_/g, ' '));
    }
  });
});
