import { describe, it, expect } from 'vitest';
import { buildWhatsappOrderDoc } from './whatsapp-order-print';
import { renderDocument } from './pdf-render';
import type { Order } from '@/services/order.service';

const order = {
  _id: 'o1', orderNumber: 'DH2611140001', createdAt: '2026-11-14T09:00:00Z',
  subtotal: 57600, discountTotal: 0, shippingFee: 2500, totalAmount: 60100, currency: 'NGN',
  paymentStatus: 'paid', paymentMethod: 'bank_transfer',
  items: [{ productName: 'Lagar dos Perdigões Colheita Vinho Tinto', quantity: 2, priceAtPurchase: 28800, itemSubtotal: 57600, size: { displayName: '75cl (Standard)' }, tenant: { name: 'Wyn City' } }],
  shippingAddress: { fullName: 'Smoke Tester', email: 's@e.com', phone: '+234…', addressLine1: '1 Street', city: 'MC', state: 'FCT - Abuja', country: 'Nigeria' },
  printLines: [
    { lineType: 'section', name: 'Wines', description: '', productIndex: null },
    { lineType: 'product', name: '', description: 'chilled', productIndex: 0 },
    { lineType: 'note', name: '', description: 'deliver before Friday', productIndex: null },
  ],
} as unknown as Order;

describe('buildWhatsappOrderDoc', () => {
  it('renders sections, notes and product rows from printLines', () => {
    const doc = buildWhatsappOrderDoc(order, 'quotation');
    expect(doc.docTitle).toBe('Quotation');
    expect(doc.table.rows[0][0].text).toBe('Wines');                       // section header
    expect(doc.table.rows[1][0].sub).toContain('chilled');                  // per-line description
    expect(doc.table.rows[1][4].text).toContain('57,600');                  // line total
    expect(doc.table.rows[2][0].text).toBe('deliver before Friday');        // note row
    expect(doc.totals.at(-1)!.value).toContain('60,100');
  });
  it('paid invoice keeps receipt history and a compact amount-in-words line', () => {
    const doc = buildWhatsappOrderDoc(order, 'invoice');
    expect(doc.docTitle).toBe('Invoice');
    expect(doc.issuerScope).toBe('platform');
    expect(doc.companyName).toBe('DrinksHarbour');
    expect(doc.head?.email).toBe('support@drinksharbour.com');
    expect(doc.parties[0]).toMatchObject({ heading: 'Issued by', name: 'DrinksHarbour' });
    expect(doc.table.rows.every(row => row.length === doc.table.columns.length)).toBe(true);
    expect(JSON.stringify(doc)).not.toContain('Wyn City');
    expect(doc.status).toBe('Paid');
    expect(doc.miniTables?.[0]).toMatchObject({ title: 'Payments received', compact: true });
    expect(doc.sections).toEqual([expect.objectContaining({ title: 'Amount in words', compact: true })]);
    expect(doc.words).toBeUndefined();
  });
  it('falls back to plain items when printLines is absent', () => {
    const doc = buildWhatsappOrderDoc({ ...order, printLines: null } as Order, 'quotation');
    expect(doc.table.rows.length).toBe(1);
    expect(doc.table.rows[0][0].text).toContain('Lagar dos Perdigões');
  });
});

it('prints the verified instalment and links only to the customer invoice for the balance', () => {
  const partial = {
    ...order, status: 'pending', paymentStatus: 'pending', totalAmount: 72100,
    invoice: { token: 'invoice-token', paymentReference: 'dhm-unpaid-charge' },
    whatsappPaymentReceipts: [
      { reference: 'merchant-reference', transactionId: 'KPY-PAY-test', amount: 19200,
        method: 'korapay', channel: 'bank_transfer', paidAt: '2026-11-15T12:00:00Z' },
    ],
  };
  const doc = buildWhatsappOrderDoc(partial, 'invoice');
  expect(doc.status).toBe('Partially paid');
  expect(doc.totals.at(-1)).toMatchObject({ label: 'Balance due', value: 'NGN 52,900.00' });
  expect(doc.miniTables?.[0].rows[0].map(cell => cell.text)).toEqual([
    '15 Nov 2026', 'KPY-PAY-test', 'KoraPay · Bank Transfer', 'NGN 19,200.00',
  ]);
  const url = doc.sections.find(section => section.title === 'How to pay')?.link?.url;
  expect(url).toContain('/invoice/o1?token=invoice-token');
  expect(renderDocument(doc).output()).toContain('/URI (' + url + ')');
  expect(JSON.stringify(doc)).not.toContain('dhm-unpaid-charge');
  expect(buildWhatsappOrderDoc({ ...partial, status: 'cancelled' }, 'invoice').sections.some(section => section.link)).toBe(false);
  expect(buildWhatsappOrderDoc(partial, 'quotation').miniTables).toBeUndefined();
});

it('fits a two-item paid invoice with two instalments on one page', () => {
  const doc = buildWhatsappOrderDoc({
    ...order, printLines: null, totalAmount: 72100, subtotal: 66600, shippingFee: 5500,
    items: [
      { ...order.items[0], quantity: 1, priceAtPurchase: 47400, itemSubtotal: 47400 },
      { ...order.items[0], quantity: 12, priceAtPurchase: 1600, itemSubtotal: 19200 },
    ],
    whatsappPaymentReceipts: [
      { reference: 'KPY-PAY-first', amount: 19200, method: 'korapay', channel: 'bank_transfer', paidAt: '2026-11-14T12:00:00Z' },
      { reference: 'KPY-PAY-second', amount: 52900, method: 'korapay', channel: 'bank_transfer', paidAt: '2026-11-15T12:00:00Z' },
    ],
  }, 'invoice');
  expect(renderDocument(doc).getNumberOfPages()).toBe(1);
});
