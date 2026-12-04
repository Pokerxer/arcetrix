import { expect, it } from 'vitest';
import type { Order } from '@/services/order.service';
import { mergeOrderUpdate } from './order-update';

it('keeps product, size and tenant details after a mutation returns raw IDs', () => {
  const previous: Order = {
    _id: 'order', orderNumber: 'DH-1', status: 'pending', paymentStatus: 'pending',
    paymentMethod: 'bank_transfer', currency: 'NGN', subtotal: 10, totalAmount: 10,
    taxAmount: 0, discountTotal: 0, shippingFee: 0, placedAt: '', createdAt: '', updatedAt: '',
    items: [{
      _id: 'line', quantity: 1, priceAtPurchase: 10, itemSubtotal: 10,
      product: { _id: 'product', name: 'Test whisky', images: [{ url: '/image.webp' }] },
      subproduct: { _id: 'listing', name: 'Test listing' },
      size: { _id: 'size', displayName: '70cl' },
      tenant: { _id: 'tenant', name: 'Wyn City' },
    }],
  };
  const update = {
    ...previous, status: 'confirmed',
    items: [{ ...previous.items[0], product: 'product', subproduct: 'listing', size: 'size', tenant: 'tenant' }],
  } as unknown as Order;

  expect(mergeOrderUpdate(previous, update).items[0]).toEqual(previous.items[0]);
  expect(mergeOrderUpdate(previous, update).status).toBe('confirmed');
  const different = { ...update, items: [{ ...update.items[0], tenant: 'different' }] } as unknown as Order;
  expect(mergeOrderUpdate(previous, different).items[0].tenant).toBeUndefined();
});
