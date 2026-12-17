import { describe, expect, it } from 'vitest';
import {
  ACTION_TARGET_STATES,
  PICKUP_ACTIONS,
  actionAvailability,
  allowedActions,
  canCollect,
  canHandover,
} from './actions';
import { pickupApi } from './api';
import { RESERVATION_STATES, type ReservationState } from './types';

const base = { pendingRevision: null, activeAttempt: null };
const online = { online: true };

describe('pickup actions', () => {
  it('no cashier action can move a reservation to paid or paid_uncollected', () => {
    for (const action of PICKUP_ACTIONS) {
      expect(ACTION_TARGET_STATES[action]).not.toContain('paid');
      expect(ACTION_TARGET_STATES[action]).not.toContain('paid_uncollected');
    }
  });

  it('has no mark-paid / cash / override action or API call', () => {
    const forbidden = /paid|cash|override|manual|settle|verify/i;
    for (const action of PICKUP_ACTIONS) expect(action).not.toMatch(forbidden);
    for (const call of Object.keys(pickupApi))
      expect(call).not.toMatch(forbidden);
  });

  it('handover is enabled only in paid / paid_uncollected', () => {
    for (const state of RESERVATION_STATES) {
      const expected = state === 'paid' || state === 'paid_uncollected';
      expect(canHandover(state)).toBe(expected);
      expect(
        allowedActions({ ...base, state }, online).includes('handover')
      ).toBe(expected);
    }
  });

  it('collect only after handover', () => {
    for (const state of RESERVATION_STATES) {
      expect(canCollect(state)).toBe(state === 'handed_over');
      expect(
        allowedActions({ ...base, state }, online).includes('collect')
      ).toBe(state === 'handed_over');
    }
  });

  it('maps each state to its actions', () => {
    const cases: [ReservationState, string[]][] = [
      ['reserved_unconfirmed', ['confirm', 'decline']],
      ['confirmed_held', ['collect_payment', 'revise', 'cancel']],
      ['awaiting_payment', ['collect_payment', 'revise', 'cancel']],
      ['paid', ['handover']],
      ['paid_uncollected', ['handover']],
      ['handed_over', ['collect']],
      ['collected', []],
      ['declined', []],
      ['cancelled', []],
      ['expired_unpaid', []],
      ['refund_pending', []],
      ['refunded', []],
    ];
    for (const [state, actions] of cases)
      expect(allowedActions({ ...base, state }, online)).toEqual(actions);
  });

  it('a pending revision blocks payment and further revision', () => {
    const r = {
      state: 'confirmed_held' as const,
      activeAttempt: null,
      pendingRevision: {
        revision: 2,
        items: [],
        totalMinor: 1,
        previousTotalMinor: 2,
        createdAt: '',
      },
    };
    expect(allowedActions(r, online)).toEqual(['cancel']);
    const pay = actionAvailability(r, online).find(
      (a) => a.action === 'collect_payment'
    );
    expect(pay?.enabled).toBe(false);
    expect(pay?.reason).toMatch(/customer/);
  });

  it('cancel is blocked while a payment attempt is live', () => {
    for (const state of ['pending', 'uncertain'] as const) {
      const acts = allowedActions(
        {
          state: 'awaiting_payment',
          pendingRevision: null,
          activeAttempt: { state },
        },
        online
      );
      expect(acts).not.toContain('cancel');
    }
    expect(
      allowedActions(
        {
          state: 'awaiting_payment',
          pendingRevision: null,
          activeAttempt: { state: 'expired' },
        },
        online
      )
    ).toContain('cancel');
  });

  it('offline disables everything', () => {
    for (const state of RESERVATION_STATES) {
      expect(allowedActions({ ...base, state }, { online: false })).toEqual([]);
    }
  });
});
