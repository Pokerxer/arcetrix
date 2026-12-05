import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import OrderConfirmationPage from './page';

const { params, orderFetch } = vi.hoisted(() => ({
  params: new URLSearchParams(),
  orderFetch: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => params }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/lib/gtag', () => ({ purchaseEvent: vi.fn() }));
vi.mock('@/lib/consent', () => ({ hasConsent: () => false }));
vi.mock('@/lib/purchaseTracking', () => ({ buildPaidPurchaseEvent: () => null }));
vi.mock('@/lib/pixels', () => ({ firePurchase: vi.fn() }));
vi.mock('@/config/payment-methods', () => ({ paymentMethodLabel: (method: string) => method }));
vi.mock('@/context/FirstOrderPerkContext', () => ({ useFirstOrderPerk: () => ({ refresh: vi.fn() }) }));
vi.mock('@/components/Product/DeliveredReviewRequest', () => ({ default: () => null }));
vi.stubGlobal('fetch', orderFetch);

afterEach(() => {
  cleanup();
  orderFetch.mockReset();
  for (const key of [...params.keys()]) params.delete(key);
  localStorage.clear();
});

const confirmationOrder = {
  _id: 'order-a', orderNumber: 'DH2605130001', status: 'confirmed', paymentStatus: 'paid',
  paymentMethod: 'card', subtotal: 52000, discountTotal: 0, shippingFee: 2500, totalAmount: 54500,
  placedAt: '2026-12-01T10:00:00.000Z',
  items: [{ product: { name: 'P', slug: 'p' }, subproduct: null, size: null, tenant: null, quantity: 1, priceAtPurchase: 52000, itemSubtotal: 52000 }],
  shippingAddress: { fullName: 'Ada Obi', email: 'ada@example.com', phone: '08031234567', addressLine1: '12 Gana Street', city: 'Maitama', state: 'FCT - Abuja', country: 'Nigeria' },
};

function mockOrderFetch() {
  orderFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { order: confirmationOrder } }) });
}

it('a guest gets a prominent Track this order deep link that carries only the reference', async () => {
  params.set('orderId', 'order-a');
  // Guest proof present on the confirmation device (as after guest checkout).
  localStorage.setItem('dh:guest-order:order-a', 'proof-token');
  mockOrderFetch();
  render(<OrderConfirmationPage />);
  const trackLinks = await screen.findAllByRole('link', { name: 'Track this order' });
  expect(trackLinks.length).toBeGreaterThanOrEqual(1);
  const target = new URL(trackLinks[0].getAttribute('href')!, 'https://drinksharbour.com');
  expect(target.pathname).toBe('/order-tracking');
  expect(target.searchParams.get('ref')).toBe('DH2605130001');
  // The contact never rides in the URL.
  expect(trackLinks.map(l => l.getAttribute('href')).join(' ')).not.toContain('example.com');
});

it('a signed-in customer keeps the account path and gets no guest deep link', async () => {
  params.set('orderId', 'order-a');
  mockOrderFetch();
  render(<OrderConfirmationPage />);
  await screen.findByRole('link', { name: 'View All Orders' });
  expect(screen.queryByRole('link', { name: 'Track this order' })).toBeNull();
});
