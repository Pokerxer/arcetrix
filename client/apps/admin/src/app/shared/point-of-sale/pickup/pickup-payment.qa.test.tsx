// @vitest-environment jsdom
// QA acceptance (06-acceptance-tests.md) — C6-09: each payment state renders in
// Collect payment with distinct copy, and the way forward to handover exists
// only once the SERVER reports the payment verified and the order paid. Also
// renders the P7 handover footer: "Hand over order" is enabled only for a paid
// order with a recorded sale. The API is mocked (no network). Fictional data.
import React from 'react';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PaymentAttempt, PaymentStatus, PosReservation, ReservationState } from './types';

const paymentStatus = vi.fn();
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  pickupApi: {
    paymentStatus: (...a: unknown[]) => paymentStatus(...a),
    getOrder: vi.fn(async () => { throw new Error('not needed'); }),
    createPaymentLink: vi.fn(),
    cancel: vi.fn(),
    handover: vi.fn(),
    collect: vi.fn(),
  },
}));
vi.mock('qrcode.react', () => ({
  QRCodeSVG: (p: { 'aria-label'?: string }) => <svg role="img" aria-label={p['aria-label']} />,
}));

import { PickupPayment } from './pickup-payment';
import { PickupHandover } from './pickup-handover';

const ctx = { token: 'pos-token', shopId: 'shop-wuse2' };
const future = () => new Date(Date.now() + 10 * 60000).toISOString();
const attempt = (over: Partial<PaymentAttempt> = {}): PaymentAttempt => ({
  id: 'a1', reference: 'dhp-qa-ref-1', checkoutUrl: 'https://stub.pay.local/checkout/dhp-qa-ref-1',
  amountMinor: 2000000, currency: 'NGN', expiresAt: future(), state: 'pending', ...over,
});
const reservation = (state: ReservationState, over: Partial<PosReservation> = {}): PosReservation =>
  ({
    id: 'r1', number: 'DH-PU-00001', state, tenantName: 'Harbourline Wines',
    branch: { name: 'Wuse 2', address: '12 Fictional Cres', hours: [], instructions: '' },
    pickupWindow: { start: '2026-12-15T09:00:00.000Z', end: '2026-12-15T11:00:00.000Z' },
    holdExpiresAt: null, confirmDeadline: null,
    items: [{ lineId: 'L1', subProductId: 'sp', sizeId: 's', packQty: 1, name: 'Harbourline Reserve Shiraz', sizeLabel: '75cl', packLabel: 'Single', quantity: 1, unitPriceMinor: 2000000, lineTotalMinor: 2000000 }],
    totalMinor: 2000000, currency: 'NGN', revision: 1, pendingRevision: null, payment: null,
    createdAt: '2026-12-15T08:00:00.000Z', updatedAt: '2026-12-15T08:00:00.000Z',
    firstName: 'Cust', sale: null, activeAttempt: null, events: [], ...over,
  }) as PosReservation;

const CASES: { name: string; status: PaymentStatus; title: string; forward: boolean }[] = [
  { name: 'pending', title: 'Waiting for payment', forward: false,
    status: { state: 'pending', reservationState: 'awaiting_payment', attempt: attempt(), sale: null, suspense: [] } },
  { name: 'failed', title: 'Payment failed', forward: false,
    status: { state: 'failed', reservationState: 'confirmed_held', attempt: attempt({ state: 'failed' }), sale: null, suspense: [] } },
  { name: 'expired', title: 'Code expired', forward: false,
    status: { state: 'expired', reservationState: 'confirmed_held', attempt: attempt({ state: 'expired' }), sale: null, suspense: [] } },
  { name: 'uncertain', title: 'Checking previous payment', forward: false,
    status: { state: 'uncertain', reservationState: 'awaiting_payment', attempt: attempt({ state: 'uncertain' }), sale: null, suspense: [] } },
  { name: 'reconciliation (mismatch)', title: 'Held for reconciliation — do not hand over', forward: false,
    status: { state: 'mismatch', reservationState: 'awaiting_payment', attempt: attempt({ state: 'mismatch' }), sale: null,
      suspense: [{ id: 's1', kind: 'mismatch', state: 'open', amountMinor: 2000000, currency: 'USD', detail: null, createdAt: '2026-12-15T08:00:00.000Z' }] } },
  { name: 'verified (sale still being recorded)', title: 'Payment verified', forward: false,
    status: { state: 'verified', reservationState: 'awaiting_payment', attempt: attempt({ state: 'verified' }), sale: null, suspense: [] } },
  { name: 'verified + paid on server', title: 'Payment verified', forward: true,
    status: { state: 'verified', reservationState: 'paid', attempt: attempt({ state: 'verified' }), sale: { id: 'o1', number: 'ORD-1' }, suspense: [] } },
];

afterEach(() => { cleanup(); paymentStatus.mockReset(); });

describe('C6-09: Collect payment per state', () => {
  const titles = new Set(CASES.filter((c) => c.name !== 'verified + paid on server').map((c) => c.title));
  it('every non-paid state has its own title (distinct copy)', () => {
    // 6 non-paid states → 6 different titles (the paid case reuses "Payment verified" on purpose)
    expect(titles.size).toBe(CASES.length - 1);
  });

  for (const c of CASES) {
    it(`${c.name}: shows "${c.title}"; forward to handover ${c.forward ? 'offered' : 'NOT offered'}; never a manual paid control`, async () => {
      paymentStatus.mockResolvedValue(c.status);
      render(
        <PickupPayment ctx={ctx} online reservation={reservation('awaiting_payment')} initialAttempt={attempt()}
          onReservation={() => {}} onBack={() => {}} onContinue={() => {}} />
      );
      await waitFor(() => expect(paymentStatus).toHaveBeenCalled());
      await waitFor(() => expect(screen.getAllByText(c.title).length).toBeGreaterThan(0));
      const forward = screen.queryByRole('button', { name: 'Continue to receipt' });
      if (c.forward) expect(forward).toBeTruthy();
      else expect(forward).toBeNull();
      for (const b of screen.getAllByRole('button')) {
        expect(b.textContent || '').not.toMatch(/mark\s*(as\s*)?paid|cash|override|hand over/i);
      }
      if (c.status.state === 'mismatch') {
        expect(screen.getByText('Handover is blocked. Call support if the customer is waiting.')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /New payment code|Try again/ })).toBeNull();
      }
      if (c.status.state === 'failed') expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
      if (c.status.state === 'expired') expect(screen.getByRole('button', { name: 'New payment code' })).toBeTruthy();
      if (c.status.state === 'pending') expect(screen.getByRole('img', { name: /Payment QR code for/ })).toBeTruthy();
      if (c.status.state === 'verified' && !c.forward) {
        expect(screen.getByRole('button', { name: /Payment verified — finishing the sale/ })).toBeTruthy();
      }
    });
  }
});

describe('C6-09 / P7: Hand over order is enabled only for a server-paid order with a sale', () => {
  const renderHandover = (r: PosReservation, online = true) =>
    render(<PickupHandover ctx={ctx} online={online} reservation={r} staffName="Chidi" onReservation={() => {}} onBack={() => {}} />);
  const handoverButton = () => screen.getByRole('button', { name: 'Hand over order' }) as HTMLButtonElement;

  for (const state of ['confirmed_held', 'awaiting_payment'] as ReservationState[]) {
    it(`${state}: disabled, "Waiting for server-verified payment."`, () => {
      renderHandover(reservation(state));
      expect(handoverButton().disabled).toBe(true);
      expect(screen.getByText('Waiting for server-verified payment.')).toBeTruthy();
    });
  }
  it('paid but sale not recorded yet: disabled', () => {
    renderHandover(reservation('paid'));
    expect(handoverButton().disabled).toBe(true);
    expect(screen.getByText('Waiting for the POS sale to be recorded.')).toBeTruthy();
  });
  it('paid + sale, offline: disabled', () => {
    renderHandover(reservation('paid', { sale: { id: 'o1', number: 'ORD-1' } }), false);
    expect(handoverButton().disabled).toBe(true);
  });
  for (const state of ['paid', 'paid_uncollected'] as ReservationState[]) {
    it(`${state} + sale, online: enabled`, () => {
      renderHandover(reservation(state, { sale: { id: 'o1', number: 'ORD-1' } }));
      expect(handoverButton().disabled).toBe(false);
    });
  }
});
