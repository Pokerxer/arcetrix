import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import QuoteActions from './QuoteActions';
import type { BusinessQuote } from './business-quote-types';

const businessFetch = vi.hoisted(() => vi.fn());
vi.mock('./business-api', async (original) => ({ ...await original<typeof import('./business-api')>(), businessFetch }));

const quote: BusinessQuote = {
  _id: 'quote-id', status: 'sent', version: 2, customer: { registeredName: 'Test Hotel' },
  lines: [{ requestItem: 'line-id', productName: 'Test beverage', quantity: 2, unit: 'cases',
    unitPrice: 25000, discountAmount: 1000, taxAmount: 200, substitution: { productName: 'Proposed beverage' } }],
  subtotal: 50000, discountTotal: 1000, taxAmount: 200, shippingFee: 0, packagingFee: 0,
  total: 49200, validUntil: '2026-12-01', depositAmount: 0, amountPaid: 0, balance: 49200, receipts: [],
};
const path = '/organizations/org/requests/request/quotes/quote-id';

afterEach(() => { cleanup(); vi.resetAllMocks(); vi.restoreAllMocks(); });

it('requires substitute and age confirmation before accepting the exact quotation', async () => {
  businessFetch.mockResolvedValueOnce({ ...quote, status: 'accepted' });
  render(<QuoteActions initial={quote} role="owner" approved path={path} returnReference={null} onRefresh={vi.fn()} />);
  const accept = screen.getByRole('button', { name: 'Accept quotation' }) as HTMLButtonElement;
  expect(accept.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /18 or older/ }));
  expect(accept.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /approve the substitutions/ }));
  fireEvent.click(accept);
  await waitFor(() => expect(businessFetch).toHaveBeenCalledWith(`${path}/respond`, {
    method: 'POST', body: JSON.stringify({ action: 'accept', reason: '', ageVerified: true, acceptSubstitutions: true }),
  }));
  expect(await screen.findByRole('button', { name: /Pay in full/ })).toBeTruthy();
});

it('requires explicit confirmation before declining', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<QuoteActions initial={quote} role="owner" approved path={path} returnReference={null} onRefresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Decline quotation' }));
  expect(confirm).toHaveBeenCalledOnce();
  expect(businessFetch).not.toHaveBeenCalled();
});
