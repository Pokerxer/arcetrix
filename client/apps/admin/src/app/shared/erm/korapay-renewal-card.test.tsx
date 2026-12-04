// @vitest-environment jsdom
import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import type { ErmPlan, ErmStatus } from '@/services/erm.service';

const svc = vi.hoisted(() => ({
  getKorapayQuote: vi.fn(),
  startKorapayCheckout: vi.fn(),
  verifyKorapayPayment: vi.fn(),
}));
vi.mock('@/services/erm.service', async (orig) => ({ ...(await orig<object>()), ...svc }));

import KorapayRenewalCard from './korapay-renewal-card';

const plans = [
  { key: 'free_trial', label: 'Free Trial', priceMonthly: 0, addOnsAllowed: false },
  { key: 'starter', label: 'Starter', priceMonthly: 15000, addOnsAllowed: false },
  { key: 'pro', label: 'Pro', priceMonthly: 65000, addOnsAllowed: true },
] as ErmPlan[];
const status = { plan: 'free_trial', canManageBilling: true, addOns: [], billingProvider: 'korapay' } as unknown as ErmStatus;

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('prices the selection on the server and pays the quoted total', async () => {
  svc.getKorapayQuote.mockResolvedValue({
    planKey: 'starter', months: 3, lines: [{ label: 'Starter plan', monthly: 15000, quantity: 1 }],
    monthlyTotal: 15000, amount: 45000, appliesAs: 'restart', startsAt: '2026-12-01', endsAt: '2027-03-01',
  });
  svc.startKorapayCheckout.mockResolvedValue({ authorizationUrl: 'https://checkout.korapay.com/x', reference: 'DHERM-1', amount: 45000 });
  const assign = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...window.location, assign, search: '' }, writable: true });

  render(<KorapayRenewalCard plans={plans} status={status} token="t" />);
  expect(screen.queryByText('Free Trial')).toBeNull();
  fireEvent.click(screen.getByLabelText('3 months'));

  const pay = await screen.findByRole('button', { name: /Pay ₦45,000 with Korapay/ });
  expect(svc.getKorapayQuote).toHaveBeenLastCalledWith({ planKey: 'starter', months: 3, addOns: {} }, 't', expect.anything());
  fireEvent.click(pay);
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.korapay.com/x'));
  expect(svc.startKorapayCheckout).toHaveBeenCalledWith({ planKey: 'starter', months: 3, addOns: {} }, 't');
});

it('staff without billing rights cannot pay', () => {
  render(<KorapayRenewalCard plans={plans} status={{ ...status, canManageBilling: false }} token="t" />);
  expect(screen.queryByRole('button', { name: /Korapay/ })).toBeNull();
  expect(screen.getByText(/Only the business owner or an administrator/)).toBeTruthy();
});
