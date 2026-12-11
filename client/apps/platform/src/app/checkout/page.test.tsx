import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CheckoutPage from './page';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { saveGuestAddressDraft } from '@/lib/guestAddress';

const item = { id: 'bottle', cartItemId: 'listing:75cl', name: 'Test bottle', price: 171_200, quantity: 1, selectedSubProductId: 'listing', selectedSizeId: '75cl' };

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ isMainSite: true }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: null, isAuthenticated: false, isLoading: false }) }));
vi.mock('@/context/CartContext', () => ({
  useCart: () => ({ cartState: { cartArray: [item] }, cartStatus: 'loaded', validateCartItems: async () => ({ bottle: { status: 'ok' } }) }),
  getEffectiveUnitPrice: (line: typeof item) => line.price,
}));
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: vi.fn() }));
vi.mock('@/components/Checkout/CheckoutGiftSection', () => ({ default: () => null, useGiftPackaging: () => ({}) }));
vi.mock('@/components/AddressAutocomplete/AddressAutocomplete', () => ({ default: () => null }));
vi.mock('@/components/LocationPickerMap/LocationPickerMap', () => ({ default: () => null }));
vi.mock('@/components/Banner/PlacementBanner', () => ({ default: () => null }));
vi.mock('@/components/Banner/FirstOrderPerkBanner', () => ({ default: () => null }));
vi.mock('@/components/Merchandising/DeliveryTopUp', () => ({ default: () => null }));
vi.mock('@/components/Coupon/Coupon', () => ({ default: () => null }));
vi.mock('@/components/Payment/PaymentHandler', () => ({ default: () => null }));

const coordinates = { latitude: 9.08, longitude: 7.5 };

function roadQuote(fee: number) {
  return Response.json({ success: true, data: {
    source: 'google', label: 'Road delivery', fee, baseFee: fee, isFree: false,
    distanceKm: 0, deliveryDaysMin: 0, deliveryDaysMax: 0,
  } });
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/shipping/lgas')
    ? Response.json({ success: true, data: ['Abuja Municipal'] })
    : Response.json({ enabled: false })));
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  saveGuestAddressDraft({
    firstName: 'Test', lastName: 'Buyer', email: 'buyer@example.test', phone: '+2348000000000',
    address: 'Test street', state: 'FCT - Abuja', lga: 'Abuja Municipal', zipCode: '', country: 'Nigeria',
    coordinates: { lat: coordinates.latitude, lon: coordinates.longitude },
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('uses the quoted map pin and amount when starting payment, and refreshes a changed fee before the next attempt', async () => {
  const initialize = vi.fn().mockImplementationOnce(() => Response.json({
    code: 'CHECKOUT_DELIVERY_QUOTE_CHANGED', message: 'Delivery fee could not be verified',
  }, { status: 400 })).mockImplementation(() => Response.json({
    success: true, data: { reference: 'checkout-fixture', authorizationUrl: '#test-payment' },
  }));
  const quotes = vi.fn((_params: URLSearchParams) => roadQuote(initialize.mock.calls.length ? 3500 : 2500));
  vi.mocked(fetchWithAuth).mockImplementation(async (url, init) => {
    if (String(url).includes('/shipping/calculate?')) return quotes(new URL(String(url), window.location.origin).searchParams);
    if (String(url).includes('/korapay/initialize') && typeof init?.body === 'string') return initialize(JSON.parse(init.body));
    throw new Error(`Unexpected checkout request ${url}`);
  });

  render(<CheckoutPage />);
  fireEvent.click(await screen.findByRole('button', { name: /pay ₦173,700/i }, { timeout: 2500 }));
  await waitFor(() => expect(initialize).toHaveBeenCalledTimes(1));
  const [query] = quotes.mock.calls.at(-1)!;
  expect(initialize.mock.calls[0][0]).toMatchObject({ amount: 173_700, checkout: {
    shipping: { state: query.get('state'), lga: query.get('lga'), coordinates },
    shippingFee: 2500, shippingInfo: { source: 'google', baseFee: 2500 },
  } });
  expect(query.get('lat')).toBe(String(coordinates.latitude));
  expect(query.get('lon')).toBe(String(coordinates.longitude));
  expect(query.get('checkout')).toBe('true');

  const updatedPay = await screen.findByRole('button', { name: /pay ₦174,700/i }, { timeout: 2500 });
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Same-day delivery', { selector: 'strong' })).toBeTruthy();
  fireEvent.click(updatedPay);
  await waitFor(() => expect(window.location.hash).toBe('#test-payment'));
  expect(initialize.mock.calls[1][0]).toMatchObject({ amount: 174_700, checkout: { shippingFee: 3500 } });
  expect(JSON.parse(localStorage.getItem('pendingPayment:checkout-fixture')!)).toMatchObject({
    shippingFee: 3500, total: 174_700, formData: { shipping: { coordinates } },
  });
  window.history.replaceState(null, '', '/');
});
