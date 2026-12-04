// @vitest-environment jsdom
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { whatsappOrderService, type WhatsAppQuotationDraft } from '@/services/whatsapp-order.service';
import { DOCUMENT_EXPORT_EVENT, type DocumentExportRequest } from '@/utils/print/document-export';
import BuilderQuotationActions from './builder-quotation-actions';

vi.mock('@/hooks/use-authorization', () => ({
  useAuthorization: () => ({ user: { role: 'super_admin', token: 'staff' } }),
}));

it('prints the draft and saves a separately printable quotation snapshot', async () => {
  const draft: WhatsAppQuotationDraft = {
    customer: { fullName: 'Ada Okafor' },
    lines: [
      { lineType: 'section', productName: 'Drinks' },
      { lineType: 'product', productName: 'Woodford Reserve', quantity: 2, unitPrice: 29000 },
      { lineType: 'note', description: 'Wrap as a gift' },
    ],
    shippingFee: null,
  };
  const save = vi.spyOn(whatsappOrderService, 'saveQuotation').mockImplementation(async (_token, id, payload) => ({
    quote: { ...payload, _id: id, createdAt: '2026-11-15T13:00:00Z', subtotal: 58000, total: 58000 },
  }));
  const generate = vi.spyOn(whatsappOrderService, 'generateQuotationPaymentLink').mockResolvedValue({
    payment: { paid: false, amount: 58000, currency: 'NGN', reference: 'quote-reference',
      authorizationUrl: 'https://checkout.korapay.com/quote/pay' },
  });
  const exported = vi.fn<(event: CustomEvent<DocumentExportRequest>) => void>();
  const listener = (event: Event) => exported(event as CustomEvent<DocumentExportRequest>);
  window.addEventListener(DOCUMENT_EXPORT_EVENT, listener);
  const view = render(<BuilderQuotationActions token="staff" draft={draft} disabled={false} />);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Quotation' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Print quotation' }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Payment link' })).toBeNull();
    const [document] = exported.mock.calls[0][0].detail.models;
    expect(document.status).toBe('Draft quotation');
    expect(document.totals).toContainEqual({ label: 'Delivery', value: 'To be confirmed' });
    expect(document.table.rows.map(row => row[0].text)).toEqual(['Drinks', 'Woodford Reserve', 'Wrap as a gift']);

    fireEvent.click(screen.getByRole('button', { name: 'Quotation' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Save quotation' }));
    await screen.findByRole('button', { name: 'Payment link' });
    expect(save).toHaveBeenCalledWith('staff', expect.any(String), draft);

    fireEvent.click(screen.getByRole('button', { name: 'Quotation' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Print quotation' }));
    const [saved] = exported.mock.calls[1][0].detail.models;
    expect(saved.number).toBe(`WAQ-${save.mock.calls[0][1].toUpperCase()}`);
    expect(saved.status).toBe('Quotation');
    expect(saved.issuerScope).toBe('platform');
    fireEvent.click(screen.getByRole('button', { name: 'Payment link' }));
    const modal = within(await screen.findByRole('dialog', { name: 'KoraPay payment link' }));
    expect(modal.getByText('Quotation total')).toBeTruthy();
    expect(modal.getByText('Excludes delivery')).toBeTruthy();
    const checkout = await modal.findByRole('link', { name: 'Open checkout' });
    expect(checkout.getAttribute('href')).toBe('https://checkout.korapay.com/quote/pay');
    expect(generate).toHaveBeenCalledWith('staff', save.mock.calls[0][1]);
    fireEvent.click(modal.getByRole('button', { name: 'Close payment link' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('link', { name: 'Open checkout' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Payment link' }));
    expect(await screen.findByRole('link', { name: 'Open checkout' })).toBeTruthy();
    expect(generate).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    window.removeEventListener(DOCUMENT_EXPORT_EVENT, listener);
    save.mockRestore();
    generate.mockRestore();
  }
});
