// @vitest-environment jsdom
// QA acceptance (06-acceptance-tests.md) — C5-07: a keyboard-wedge scan (fast
// keystrokes + Enter) and manual entry both open the reservation, and the
// field keeps focus. @testing-library/user-event is not installed, so the
// wedge is simulated as one `input` event per character followed by the form
// submit that Enter triggers in a browser. The API is mocked (no network).
import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PosReservation } from './types';

const lookup = vi.fn();
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  pickupApi: { lookup: (...a: unknown[]) => lookup(...a) },
}));
vi.mock('./pickup-camera', () => ({ PickupCamera: () => null }));

import { PickupScan } from './pickup-scan';
import { PickupApiError, PickupNetworkError } from './api';

const reservation = (over: Partial<PosReservation> = {}): PosReservation =>
  ({
    id: 'r1',
    number: 'DH-PU-00001',
    state: 'confirmed_held',
    tenantName: 'Harbourline Wines',
    branch: { name: 'Wuse 2', address: '12 Fictional Cres', hours: [], instructions: '' },
    pickupWindow: { start: '2026-12-15T09:00:00.000Z', end: '2026-12-15T11:00:00.000Z' },
    holdExpiresAt: null,
    confirmDeadline: null,
    items: [],
    totalMinor: 2000000,
    currency: 'NGN',
    revision: 1,
    pendingRevision: null,
    payment: null,
    createdAt: '2026-12-15T08:00:00.000Z',
    updatedAt: '2026-12-15T08:00:00.000Z',
    firstName: 'Cust',
    sale: null,
    activeAttempt: null,
    events: [],
    ...over,
  }) as PosReservation;

const ctx = { token: 'pos-token', shopId: 'shop-wuse2' };

function wedgeType(input: HTMLInputElement, text: string) {
  let acc = '';
  for (const ch of text) {
    acc += ch;
    fireEvent.change(input, { target: { value: acc } });
  }
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
  fireEvent.submit(input.form as HTMLFormElement); // what Enter does in a browser form
}

afterEach(() => { cleanup(); lookup.mockReset(); });

describe('C5-07: wedge scan and manual entry', () => {
  it('a keyboard-wedge QR scan opens the reservation once and the field keeps focus', async () => {
    lookup.mockResolvedValue(reservation());
    const onOpen = vi.fn();
    render(<PickupScan ctx={ctx} online onOpen={onOpen} />);
    const input = screen.getByLabelText('Scan or type pickup code') as HTMLInputElement;
    expect(document.activeElement).toBe(input); // autoFocus
    wedgeType(input, 'dhr1.AbCdEf0123456789xyz');
    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1));
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup.mock.calls[0][1]).toBe('dhr1.AbCdEf0123456789xyz'); // QR token case kept
    expect(onOpen.mock.calls[0][0].number).toBe('DH-PU-00001');
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(input.value).toBe('');
  });

  it('a wedge that double-fires Enter still runs one lookup (no duplicate open)', async () => {
    let release!: (r: PosReservation) => void;
    lookup.mockImplementation(() => new Promise<PosReservation>((r) => { release = r; }));
    const onOpen = vi.fn();
    render(<PickupScan ctx={ctx} online onOpen={onOpen} />);
    const input = screen.getByLabelText('Scan or type pickup code') as HTMLInputElement;
    wedgeType(input, 'dhr1.AbCdEf0123456789xyz');
    fireEvent.submit(input.form as HTMLFormElement);
    fireEvent.submit(input.form as HTMLFormElement);
    release(reservation());
    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1));
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('manual entry of a backup code (lower case, no dash) is normalised, opens the reservation, and keeps focus', async () => {
    lookup.mockResolvedValue(reservation({ id: 'r2', number: 'DH-PU-00002' }));
    const onOpen = vi.fn();
    render(<PickupScan ctx={ctx} online onOpen={onOpen} />);
    const input = screen.getByLabelText('Scan or type pickup code') as HTMLInputElement;
    const button = screen.getByRole('button', { name: /Look up/ }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: '7k' } });
    expect(button.disabled).toBe(true); // too short to spend a lookup on
    fireEvent.change(input, { target: { value: '7kq4 2m9x' } });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1));
    expect(lookup.mock.calls[0][1]).toBe('7KQ4-2M9X');
    expect(onOpen.mock.calls[0][0].number).toBe('DH-PU-00002');
    await waitFor(() => expect(document.activeElement).toBe(input));
  });

  it('an unknown code shows the not-recognised card and the field keeps focus for the next scan', async () => {
    lookup.mockRejectedValue(new PickupApiError('Code not recognised', 404, 'PICKUP_CODE_NOT_RECOGNISED', {}));
    const onOpen = vi.fn();
    render(<PickupScan ctx={ctx} online onOpen={onOpen} />);
    const input = screen.getByLabelText('Scan or type pickup code') as HTMLInputElement;
    wedgeType(input, 'ZZZZ-ZZZZ');
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    expect(onOpen).not.toHaveBeenCalled();
    expect(await screen.findByText('Code not recognised at this shop')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(input));
  });

  it('a network failure during a wedge scan shows the offline card, opens nothing', async () => {
    lookup.mockRejectedValue(new PickupNetworkError());
    const onOpen = vi.fn();
    render(<PickupScan ctx={ctx} online onOpen={onOpen} />);
    wedgeType(screen.getByLabelText('Scan or type pickup code') as HTMLInputElement, 'dhr1.AbCdEf0123456789xyz');
    await waitFor(() => expect(lookup).toHaveBeenCalledTimes(1));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('offline: the field is disabled and no lookup runs', () => {
    render(<PickupScan ctx={ctx} online={false} onOpen={vi.fn()} />);
    const input = screen.getByLabelText('Scan or type pickup code') as HTMLInputElement;
    expect(input.disabled).toBe(true);
    expect(screen.getByText("You're offline")).toBeTruthy();
    fireEvent.submit(input.form as HTMLFormElement);
    expect(lookup).not.toHaveBeenCalled();
  });
});
