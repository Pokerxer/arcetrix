import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import OrderTrackingPage from '@/app/order-tracking/page';

const { fetcher, guestFetch, auth, params } = vi.hoisted(() => ({
  fetcher: vi.fn(),   // fetchWithAuth — the signed-in order lookup
  guestFetch: vi.fn(), // global fetch — the guest tracking endpoint
  auth: { token: 'session-a' as string | null, user: { _id: 'customer-a' } as { _id: string } | null },
  params: new URLSearchParams(),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({ useSearchParams: () => params }));
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: fetcher }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/components/Orders/ShipmentProgress', () => ({ default: () => null }));
vi.stubGlobal('fetch', guestFetch);

afterEach(() => {
  cleanup();
  fetcher.mockReset();
  guestFetch.mockReset();
  for (const key of [...params.keys()]) params.delete(key);
  auth.token = 'session-a';
  auth.user = { _id: 'customer-a' };
});

// ── Signed-in experience (unchanged) ─────────────────────────────────────────

it('connects the order number label and announces lookup failures', async () => {
  fetcher.mockRejectedValue(new Error('Connection failed. Try again.'));
  render(<OrderTrackingPage />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Order number' }), { target: { value: 'DH123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Track Order' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Connection failed');
});

const order = {
  _id: 'order-a', orderNumber: 'DH123', status: 'confirmed', placedAt: '2026-10-27T10:00:00Z',
  items: [], subtotal: 1000, shippingFee: 0, discountTotal: 0, totalAmount: 1000,
  shippingAddress: { fullName: 'Customer A', addressLine1: 'Abuja', city: 'Abuja', state: 'FCT', country: 'Nigeria', phone: '08000000000' },
};
it('refreshes recorded order status and clears the result on account change', async () => {
  fetcher.mockImplementation(async (url: string) => ({
    ok: true, status: 200,
    json: async () => url.includes('customer-shipments') ? { data: { orderId: 'order-a', managed: false, groups: [] } } : { data: { order } },
  }));
  const view = render(<OrderTrackingPage />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Order number' }), { target: { value: 'DH123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Track Order' }));
  await screen.findByText('Order #DH123');
  fetcher.mockImplementation(async (url: string) => ({ ok: true, status: 200, json: async () => url.includes('customer-shipments') ? { data: { orderId: 'order-a', managed: false, groups: [] } } : { data: { order: { ...order, status: 'delivered' } } } }));
  fireEvent.click(screen.getByRole('button', { name: 'Refresh order status' }));
  await screen.findByRole('link', { name: 'Return Items' });
  auth.token = null;
  auth.user = null;
  view.rerender(<OrderTrackingPage />);
  expect(screen.queryByText('Customer A')).toBeNull();
  // Signed out, the guest form takes over instead of a dead sign-in wall.
  expect(screen.getByRole('textbox', { name: 'Order number' })).toBeTruthy();
});

// ── Guest experience (audit item 12) ─────────────────────────────────────────

const guestOrder = {
  orderNumber: 'DH2605130001', status: 'shipped', paymentStatus: 'paid', currency: 'NGN',
  placedAt: '2026-11-28T10:00:00.000Z',
  delivery: { method: 'standard', etaDaysMin: 3, etaDaysMax: 5, zoneLabel: 'North Central' },
  destination: { city: 'Maitama', state: 'FCT - Abuja' },
  items: [{ name: "Hendrick's Gin", size: '70cl', quantity: 2, priceAtPurchase: 26000, itemSubtotal: 52000 }],
  note: 'Left the seller on 1 Dec 2026 and is on the way.',
};

it('prefills the reference from a deep link and keeps a sign-in path with it preserved', () => {
  auth.token = null;
  auth.user = null;
  params.set('ref', 'DH2605130001');
  render(<OrderTrackingPage />);
  const reference = screen.getByRole('textbox', { name: 'Order number' }) as HTMLInputElement;
  expect(reference.value).toBe('DH2605130001');
  expect(screen.getByLabelText(/email or phone/i)).toBeTruthy();
  const signIn = screen.getByRole('link', { name: 'Sign in for full order tracking' });
  const target = new URL(signIn.getAttribute('href')!, 'https://drinksharbour.com');
  expect(target.pathname).toBe('/login');
  expect(target.searchParams.get('redirect')).toBe('/order-tracking?ref=DH2605130001');
  expect(guestFetch).not.toHaveBeenCalled();
});

it('rejects wrong guest details with the constant failure message', async () => {
  auth.token = null;
  auth.user = null;
  guestFetch.mockResolvedValue({
    ok: false, status: 404,
    json: async () => ({ success: false, message: "We couldn't find an order with those details. Check the order number and the email or phone you used at checkout." }),
  });
  render(<OrderTrackingPage />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Order number' }), { target: { value: 'DH2605130001' } });
  fireEvent.change(screen.getByLabelText(/email or phone/i), { target: { value: 'other@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Track Order' }));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain("We couldn't find an order with those details");
  // Nothing was submitted before both fields were filled.
  expect(guestFetch).toHaveBeenCalledTimes(1);
});

it('blocks submission until both fields are filled', async () => {
  auth.token = null;
  auth.user = null;
  render(<OrderTrackingPage />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Order number' }), { target: { value: 'DH2605130001' } });
  fireEvent.click(screen.getByRole('button', { name: 'Track Order' }));
  expect((await screen.findByRole('alert')).textContent).toContain('email or phone');
  expect(guestFetch).not.toHaveBeenCalled();
});

it('shows the guest status panel with the timeline and the sign-in cross-sell', async () => {
  auth.token = null;
  auth.user = null;
  guestFetch.mockResolvedValue({
    ok: true, status: 200,
    json: async () => ({ success: true, data: { order: guestOrder } }),
  });
  render(<OrderTrackingPage />);
  fireEvent.change(screen.getByRole('textbox', { name: 'Order number' }), { target: { value: 'DH2605130001' } });
  fireEvent.change(screen.getByLabelText(/email or phone/i), { target: { value: 'ada@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Track Order' }));

  await screen.findByText('Order #DH2605130001');
  expect(screen.getByText("Hendrick's Gin")).toBeTruthy();
  expect(screen.getByText(/Maitama, FCT - Abuja/)).toBeTruthy();
  expect(screen.getByText(/3–5 days/)).toBeTruthy();
  // Status timeline steps are rendered.
  expect(screen.getByText('On the Way')).toBeTruthy();
  // The result never claims to be the full account view — cross-sell sign-in.
  expect(screen.getByRole('link', { name: 'Sign in for full order tracking' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Track another order' })).toBeTruthy();
  expect(guestFetch).toHaveBeenCalledTimes(1);
});

it('picks a mobile keyboard for the contact field as the guest types', () => {
  auth.token = null;
  auth.user = null;
  render(<OrderTrackingPage />);
  const contact = screen.getByLabelText(/email or phone/i) as HTMLInputElement;
  expect(contact.getAttribute('inputmode')).toBe('email');
  fireEvent.change(contact, { target: { value: '0803123' } });
  expect(contact.getAttribute('inputmode')).toBe('tel');
  fireEvent.change(contact, { target: { value: 'ada@example' } });
  expect(contact.getAttribute('inputmode')).toBe('email');
});
