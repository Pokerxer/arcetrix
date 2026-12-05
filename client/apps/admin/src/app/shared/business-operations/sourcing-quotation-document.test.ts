import { expect, test } from 'vitest';
import { sourcingQuotationDocument } from './business-quote-document';
import type { ProcurementRequest } from './records';
import type { SourcingLine } from './sourcing-types';

const request = {
  _id: 'r1', organization: { _id: 'o1', registeredName: 'Jabi Bar Lounge' }, deliveryAddress: '2 Jabi Road, Abuja',
} as unknown as ProcurementRequest;
const line = (itemId: string, extra: Partial<SourcingLine>): SourcingLine => ({
  itemId, requested: { _id: itemId, name: 'Chocolate Sauce', quantity: 2, unit: 'bottle' }, sourcing: null,
  marketplaceOffers: [], ...extra,
});

test('prints sections, notes and priced lines with quoted names, tax and totals', () => {
  const doc = sourcingQuotationDocument(request, [
    line('s', { lineType: 'section', requested: { _id: 's', name: 'Syrups', quantity: 0, unit: '' } }),
    line('a', { sourcing: {
      __v: 1, status: 'available', proposedUnitPrice: 13000, taxPercent: 7.5, quotedName: 'Sport Passion Fruit Syrup',
      quotes: [{ manualCost: true, allocatedQuantity: 2 }],
    } }),
    line('n', { lineType: 'note', requested: { _id: 'n', name: 'Deliver chilled', quantity: 0, unit: '' } }),
    line('b', { requested: { _id: 'b', name: 'Vanilla Syrup', quantity: 1, unit: 'bottle' } }),
  ], new Date('2026-11-30T12:00:00Z'));

  expect(doc.docTitle).toBe('Draft Quotation');
  expect(doc.parties[0].name).toBe('Jabi Bar Lounge');
  const rows = doc.table!.rows;
  expect(rows[0][0]).toMatchObject({ text: 'Syrups', strong: true });
  expect(rows[1][0].text).toBe('Sport Passion Fruit Syrup');
  expect(rows[1][0].sub).toContain('Requested as Chocolate Sauce');
  expect(rows[1][1].text).toBe('2 bottle');
  expect(rows[2][0].text).toBe('Deliver chilled');
  expect(rows[3][2].text).toBe('Not priced');
  // 2 × ₦13,000 = ₦26,000; 7.5% tax = ₦1,950.
  expect(doc.totals.map(total => total.value)).toEqual(['NGN 26,000.00', 'NGN 1,950.00', 'NGN 27,950.00']);
  expect(doc.sections.map(section => section.title)).toContain('Pricing in progress');
});

test('the draft quotation renders to a downloadable PDF', async () => {
  const { renderDocument } = await import('@/utils/print/pdf-render');
  const doc = sourcingQuotationDocument(request, [line('a', { sourcing: {
    __v: 1, status: 'available', proposedUnitPrice: 13000, quotes: [{ manualCost: true, allocatedQuantity: 2 }],
  } })]);
  const bytes = new Uint8Array(renderDocument(doc).output('arraybuffer'));
  expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
  expect(doc.fileName).toBe('draft-quotation-r1.pdf');
});

test('adds an entered delivery fee to the draft quotation total', () => {
  const priced = line('a', { sourcing: {
    __v: 1, status: 'available', proposedUnitPrice: 13000, taxPercent: 7.5, quotes: [{ manualCost: true, allocatedQuantity: 2 }],
  } });
  const doc = sourcingQuotationDocument(request, [priced], new Date('2026-11-30T12:00:00Z'), 5000);
  expect(doc.totals.map(total => [total.label, total.value])).toEqual([
    ['Subtotal', 'NGN 26,000.00'], ['Tax', 'NGN 1,950.00'], ['Delivery', 'NGN 5,000.00'],
    ['Total before packaging', 'NGN 32,950.00'],
  ]);
  expect(doc.sections.at(-1)!.body).not.toMatch(/Delivery and packaging fees are confirmed/);

  const noFee = sourcingQuotationDocument(request, [priced], new Date('2026-11-30T12:00:00Z'), 0);
  expect(noFee.totals.map(total => total.label)).toEqual(['Subtotal', 'Tax', 'Total before delivery and packaging']);
});
