// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { whatsappOrderService, type WhatsAppQuotation } from '@/services/whatsapp-order.service';
import { printWhatsappQuotation } from '@/utils/print/whatsapp-order-print';
import SavedQuotations from './saved-quotations';

vi.mock('./quotation-payment-link', () => ({ default: () => null }));
vi.mock('@/utils/print/whatsapp-order-print', () => ({ printWhatsappQuotation: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('links an editable quotation to the shared builder and keeps locked quotations printable', async () => {
  const quote: WhatsAppQuotation = {
    _id: 'editable', revision: 2, createdAt: '2026-11-20T08:00:00Z',
    customer: { fullName: 'Ada', email: '', phone: '' },
    lines: [{ lineType: 'product', productName: 'Woodford Reserve', quantity: 1, unitPrice: 29000 }],
    shippingFee: null, subtotal: 29000, total: 29000,
  };
  vi.spyOn(whatsappOrderService, 'listQuotations').mockResolvedValue({
    quotes: [quote, { ...quote, _id: 'locked', paymentLocked: true }], hasMore: false,
  });
  render(<SavedQuotations token="staff" />);
  const edit = await screen.findByRole('link', { name: 'Edit quotation' });
  expect(edit.getAttribute('href')).toBe('/ecommerce/orders/whatsapp/quotations/editable/edit');
  expect(screen.getByText('Editing locked · payment started')).toBeTruthy();
  const editable = edit.closest('li')!;
  fireEvent.click(within(editable).getByRole('button', { name: 'Print quotation' }));
  expect(printWhatsappQuotation).toHaveBeenCalledWith(expect.objectContaining({
    _id: 'editable', total: 29000, revision: 2,
  }));
});
