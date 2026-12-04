import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import type { POSOrderResponse, POSSettings } from '../types';
import { ReceiptPaper } from './pos-receipt';
import { buildPrintBody } from './pos-receipt-print';

test('prints the branding at the bottom of each receipt copy after custom text and coupons', () => {
  const markup = renderToStaticMarkup(
    <ReceiptPaper
      paperRef={null}
      order={{
        receiptNumber: 'RCP-001',
        placedAt: '2026-11-22T12:00:00Z',
        items: [],
        total: 1000,
        paymentMethod: 'cash',
      } as unknown as POSOrderResponse}
      settings={{ receiptFooter: 'Come again' } as POSSettings}
      staffName="Cashier"
      customerName={null}
      storeName="Shop"
      displayedTax={null}
      displayDiscount={0}
      displayNote={null}
      paymentLines={[]}
      cartSnapshot={[]}
      autoDiscounts={[]}
      nextOrderCode="SAVE10"
      nocSettings={{ type: 'pct', value: 10 }}
    />
  );
  expect(markup).toMatch(/SAVE10.*powered by soltian<\/p><\/div><\/div>$/);
  expect(markup).toContain('Come again');
  expect(buildPrintBody(markup, 2).match(/powered by soltian/g)).toHaveLength(2);
});
