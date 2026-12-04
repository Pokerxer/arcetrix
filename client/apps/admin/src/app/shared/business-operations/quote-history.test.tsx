// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DOCUMENT_EXPORT_EVENT, type DocumentExportRequest } from '@/utils/print/document-export';
import type { Quote } from './quote-types';
import { QuoteHistory } from './quote-history';

vi.mock('@/utils/print/pdf-render', () => ({
  renderDocument: vi.fn(() => {
    const doc: { autoPrint: () => unknown; output: (type: string) => unknown; save: () => void } = {
      autoPrint: () => doc, output: () => undefined, save: () => {},
    };
    doc.output = vi.fn(() => new Blob(['pdf']));
    doc.autoPrint = vi.fn(() => doc);
    doc.save = vi.fn();
    return doc;
  }),
}));

const quote: Quote = {
  _id: 'quote-1', reference: 'quote-1', request: 'request-1', organization: 'org-1', version: 2, status: 'paid',
  createdAt: '2026-11-20T10:00:00.000Z',
  lines: [{ requestItem: 'line-1', productName: 'Champagne', quantity: 3, unit: 'cases',
    unitPrice: 100000, discountAmount: 0, taxAmount: 7500 }],
  customer: { registeredName: 'Example Hotel', fullName: 'Ada Okafor', addressLine1: '1 Wuse Road',
    city: 'Abuja', state: 'FCT', email: 'buyer@example.com', phone: '08012345678' },
  subtotal: 300000, shippingFee: 15000, packagingFee: 0, taxAmount: 7500, discountTotal: 0,
  total: 322500, validUntil: '2026-12-20T10:00:00.000Z', depositAmount: 0, amountPaid: 322500, balance: 0,
  receipts: [], order: { _id: 'order-1', orderNumber: 'DHB-QUOTE1' },
};

function stubObjectUrls() {
  URL.createObjectURL = vi.fn(() => 'blob:print-url') as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn() as typeof URL.revokeObjectURL;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('prints the quotation directly without calling the API', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(window);
  stubObjectUrls();
  const call = vi.fn();
  render(<QuoteHistory quotes={[quote]} path="/admin/requests/request-1/quotes" call={call} reload={() => {}} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Print quote' }));
  await waitFor(() => expect(open).toHaveBeenCalledWith('blob:print-url', '_blank'));
  expect(call).not.toHaveBeenCalled();
});

it('falls back to the export dialog when the print tab is blocked', async () => {
  vi.spyOn(window, 'open').mockReturnValue(null);
  stubObjectUrls();
  let exported: DocumentExportRequest | undefined;
  const listener = (event: Event) => { exported = (event as CustomEvent<DocumentExportRequest>).detail; };
  window.addEventListener(DOCUMENT_EXPORT_EVENT, listener);
  try {
    render(<QuoteHistory quotes={[quote]} path="/admin/requests/request-1/quotes" call={vi.fn()} reload={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Print quote' }));
    await waitFor(() => expect(exported?.models[0].docTitle).toBe('Quotation'));
    expect(exported?.models[0].number).toBe('quote-1');
  } finally {
    window.removeEventListener(DOCUMENT_EXPORT_EVENT, listener);
  }
});

it('generates a staff payment link over the shared KoraPay claim', async () => {
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => {}) } });
  const call = vi.fn(async () => ({
    success: true, data: { authorizationUrl: 'https://checkout.korapay.com/business-pay', reference: 'dhm-link-1', amount: 322500, currency: 'NGN' },
  })) as unknown as Parameters<typeof QuoteHistory>[0]['call'];
  render(<QuoteHistory quotes={[{ ...quote, status: 'awaiting_payment', balance: 322500 }]}
    path="/admin/requests/request-1/quotes" call={call} reload={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Payment link' }));
  const modal = within(await screen.findByRole('dialog', { name: 'KoraPay payment link' }));
  expect(await modal.findByText(/322,500/)).toBeTruthy();
  await modal.findByText(/dhm-link-1/);
  fireEvent.click(modal.getByRole('button', { name: /Copy link/ }));
  await screen.findByText('Link copied.');
  expect(call).toHaveBeenCalledWith('/admin/requests/request-1/quotes/quote-1/payment', 'POST', { installment: 'balance' });
  expect(modal.getByRole('link', { name: /Open checkout/ }).getAttribute('href')).toBe('https://checkout.korapay.com/business-pay');
});

it('records an out-of-band payment from the quote card', async () => {
  const call = vi.fn(async () => ({
    success: true, data: { paid: true, receipt: { reference: 'TRF-1' }, quote: { ...quote, status: 'paid' } },
  })) as unknown as Parameters<typeof QuoteHistory>[0]['call'];
  render(<QuoteHistory quotes={[{ ...quote, status: 'awaiting_payment', balance: 322500 }]}
    path="/admin/requests/request-1/quotes" call={call} reload={() => {}} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Record payment' }));
  const modal = within(await screen.findByRole('dialog', { name: 'Record a received payment' }));
  fireEvent.click(modal.getByRole('button', { name: 'Record payment' }));
  await screen.findByText(/order is confirmed and the customer has been notified/);
  expect(call).toHaveBeenCalledWith('/admin/requests/request-1/quotes/quote-1/record-payment', 'POST',
    { amount: 322500, channel: 'bank_transfer', reference: undefined, note: undefined });
});
