// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DOCUMENT_EXPORT_EVENT, type DocumentExportRequest } from '@/utils/print/document-export';
import DocumentExportDialog from '@/app/shared/document-templates/document-export-dialog';
import type { Quote } from './quote-types';
import BusinessInvoice from './invoice';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'admin', token: 'admin-signed' } }, status: 'authenticated' }),
}));
vi.mock('@/app/shared/document-templates/use-document-identity', () => ({
  useDocumentIdentity: () => ({
    token: 'admin-signed', tenant: { slug: 'platform', name: 'DrinksHarbour' },
    hasTenant: false, scope: 'admin:admin-signed::platform', status: 'authenticated', isPOS: false,
  }),
}));
vi.mock('@/app/shared/document-templates/use-document-preferences', () => ({
  useDocumentPreferences: () => ({
    scope: 'platform', token: 'admin-signed', tenant: null, hasTenant: false,
    preferences: { version: 1, defaultTemplate: 'classic', families: {} },
    error: undefined, loading: false, reload: () => {},
  }),
}));
vi.mock('@/utils/print/pdf-render', () => ({
  renderDocument: vi.fn(() => {
    const doc: { autoPrint: () => unknown; output: (type: string) => unknown; save: () => void } = {
      autoPrint: () => doc, output: () => undefined, save: () => {},
    };
    doc.output = vi.fn((type: string) => type === 'blob' ? new Blob(['pdf']) : 'data:application/pdf;base64,QUFB');
    doc.autoPrint = vi.fn(() => doc);
    doc.save = vi.fn();
    return doc;
  }),
}));
vi.mock('@/app/shared/document-templates/pdf-preview', () => ({
  default: ({ model }: { model: { templateId: string } }) => <output aria-label="Document preview">{model.templateId}</output>,
}));

const quote: Quote = {
  _id: 'quote-1', reference: 'quote-1', request: 'request-1', organization: 'org-1', version: 1, status: 'paid',
  createdAt: '2026-11-20T10:00:00.000Z',
  lines: [{ requestItem: 'line-1', productName: 'Champagne', sizeName: '75cl', quantity: 3, unit: 'cases',
    unitPrice: 100000, discountAmount: 0, taxAmount: 7500 }],
  customer: { registeredName: 'Example Hotel', fullName: 'Ada Okafor', addressLine1: '1 Wuse Road',
    city: 'Abuja', state: 'FCT', email: 'buyer@example.com', phone: '08012345678' },
  subtotal: 300000, shippingFee: 15000, packagingFee: 0, taxAmount: 7500, discountTotal: 0,
  total: 322500, validUntil: '2026-12-20T10:00:00.000Z', depositAmount: 0, amountPaid: 322500, balance: 0,
  receipts: [{ reference: 'korapay-ref-1', amount: 322500, currency: 'NGN', paidAt: '2026-11-21T09:00:00.000Z' }],
  order: { _id: 'order-1', orderNumber: 'DHB-QUOTE1' },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('saves the paid invoice as a PDF and sends it through the export dialog', async () => {
  const fetch = vi.fn(async (url: string | URL | Request, options?: RequestInit) => {
    if (options?.method === 'POST') {
      return Response.json({ success: true, data: { channel: 'email' } });
    }
    if (String(url).endsWith('/invoice')) return Response.json({
      success: true, data: { orderNumber: 'DHB-QUOTE1', invoiceNumber: 'DHB-QUOTE1-INV',
        paidAt: '2026-11-21T09:00:00.000Z', orderStatus: 'confirmed', paymentStatus: 'paid', quote },
    });
    return Response.json({ success: false }, { status: 404 });
  });
  vi.stubGlobal('fetch', fetch);

  let exported: DocumentExportRequest | undefined;
  const listener = (event: Event) => { exported = (event as CustomEvent<DocumentExportRequest>).detail; };
  window.addEventListener(DOCUMENT_EXPORT_EVENT, listener);
  render(<BusinessInvoice requestId="request-1" quoteId="quote-1" />);
  try {
    fireEvent.click(await screen.findByRole('button', { name: 'Save or send invoice' }));
    const [model] = exported?.models ?? [];
    expect(model).toBeTruthy();
    expect([model.kind, model.docTitle, model.number]).toEqual(['invoice', 'Invoice', 'DHB-QUOTE1-INV']);
    expect(model.fileName).toBe('DHB-QUOTE1-INV.pdf');
    expect(model.status).toBe('Paid');
    expect(model.totals).toContainEqual({ label: 'Total', value: 'NGN 322,500.00', variant: 'grand' });
    expect(model.totals).toContainEqual({ label: 'Paid', value: 'NGN 322,500.00' });
    expect(model.miniTables?.[0].rows[0].map(cell => cell.text)).toEqual(['21 Nov 2026', 'korapay-ref-1', 'NGN 322,500.00']);
    expect(exported?.share?.email).toBe('buyer@example.com');

    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    try {
      render(<DocumentExportDialog request={exported!} onClose={() => {}} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Send by email' }));
      await screen.findByText('Invoice sent by email.');
      await waitFor(() => expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/business/admin/requests/request-1/quotes/quote-1/invoice/send'),
        expect.objectContaining({ method: 'POST', body: JSON.stringify({ channel: 'email', pdf: 'QUFB' }) })));
    } finally {
      HTMLDialogElement.prototype.showModal = showModal;
    }
  } finally {
    window.removeEventListener(DOCUMENT_EXPORT_EVENT, listener);
  }
});

it('prints the paid invoice directly in a new tab', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(window);
  URL.createObjectURL = vi.fn(() => 'blob:invoice-print-url') as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn() as typeof URL.revokeObjectURL;
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request) => {
    if (String(url).endsWith('/invoice')) return Response.json({
      success: true, data: { orderNumber: 'DHB-QUOTE1', invoiceNumber: 'DHB-QUOTE1-INV',
        paidAt: '2026-11-21T09:00:00.000Z', orderStatus: 'confirmed', paymentStatus: 'paid', quote },
    });
    return Response.json({ success: false }, { status: 404 });
  }));

  render(<BusinessInvoice requestId="request-1" quoteId="quote-1" />);
  try {
    fireEvent.click(await screen.findByRole('button', { name: 'Print invoice' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('blob:invoice-print-url', '_blank'));
    expect(open.mock.calls[0][0]).toContain('blob:');
  } finally {
    vi.restoreAllMocks();
  }
});
