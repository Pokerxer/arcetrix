// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Order } from '@/services/order.service';
import { whatsappOrderService } from '@/services/whatsapp-order.service';
import { DOCUMENT_EXPORT_EVENT, type DocumentExportRequest } from '@/utils/print/document-export';
import WhatsAppInvoicePanel from './invoice-panel';

vi.mock('@/hooks/use-authorization', () => ({
  useAuthorization: () => ({ user: { role: 'super_admin', token: 'staff' } }),
}));

it('prints the platform invoice, generates a KoraPay link and verifies the submitted transaction ID', async () => {
  vi.stubEnv('NEXT_PUBLIC_PLATFORM_URL', 'http://localhost:3002');
  const order: Order = {
    _id: 'order1', orderNumber: 'DH-1001', invoice: { token: 'token', paymentReference: 'ref-1' },
    items: [], currency: 'NGN', subtotal: 28800, shippingFee: 8000, discountTotal: 0,
    totalAmount: 36800, paymentStatus: 'pending', taxAmount: 0, paymentMethod: 'bank_transfer',
    status: 'pending', placedAt: '2026-11-15T15:00:00Z', createdAt: '2026-11-15T15:00:00Z',
    updatedAt: '2026-11-15T15:00:00Z',
  };
  const exported = vi.fn<(event: CustomEvent<DocumentExportRequest>) => void>();
  const listener = (event: Event) => exported(event as CustomEvent<DocumentExportRequest>);
  window.addEventListener(DOCUMENT_EXPORT_EVENT, listener);
  const generate = vi.spyOn(whatsappOrderService, 'generateKorapayLink').mockResolvedValue({
    authorizationUrl: 'https://checkout.korapay.com/example/pay',
    invoiceUrl: 'https://www.drinksharbour.com/invoice/order1?token=token', reference: 'ref-1', resendOnly: true,
  });
  const verify = vi.spyOn(whatsappOrderService, 'verifyKorapayPayment').mockResolvedValue({
    payment: { paymentStatus: 'paid', status: 'confirmed', paymentMethod: 'bank_transfer' },
  });
  const onUpdate = vi.fn();
  const view = render(<WhatsAppInvoicePanel order={order} onUpdate={onUpdate} />);
  try {
    expect(screen.getByRole('link', { name: 'Open invoice' }).getAttribute('href'))
      .toBe('https://www.drinksharbour.com/invoice/order1?token=token');
    fireEvent.click(screen.getByRole('button', { name: 'Print invoice' }));
    expect(exported.mock.calls[0][0].detail.models[0]).toMatchObject({
      kind: 'invoice', issuerScope: 'platform', companyName: 'DrinksHarbour', number: 'DH-1001',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Print quotation' }));
    expect(exported.mock.calls[1][0].detail.models[0].kind).toBe('quotation');

    fireEvent.click(screen.getByRole('button', { name: 'Generate KoraPay payment link' }));
    await screen.findByRole('button', { name: 'Copy KoraPay link' });
    expect(generate).toHaveBeenCalledWith('staff', 'order1');

    fireEvent.change(screen.getByRole('textbox', { name: 'Transaction ID or reference' }), {
      target: { value: ' KPY-PAY-example123 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify payment' }));
    await screen.findByText('KoraPay verified the payment and the order is marked paid.');
    expect(verify).toHaveBeenCalledWith('staff', 'order1', 'KPY-PAY-example123');
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ paymentStatus: 'paid', items: [] }));
  } finally {
    view.unmount();
    window.removeEventListener(DOCUMENT_EXPORT_EVENT, listener);
    vi.unstubAllEnvs();
    generate.mockRestore();
    verify.mockRestore();
  }
});
