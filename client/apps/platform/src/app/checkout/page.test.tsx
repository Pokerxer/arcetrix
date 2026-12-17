import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CheckoutPage from './page';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { saveGuestAddressDraft } from '@/lib/guestAddress';

const item = { id: 'bottle', cartItemId: 'listing:75cl', name: 'Test bottle', price: 171_200, quantity: 1, selectedSubProductId: 'listing', selectedSizeId: '75cl' };
const buyer = { _id: 'buyer', firstName: 'Test', lastName: 'Buyer', email: 'buyer@example.test', phone: '+2348000000000' };
const cartValidation = { bottle: { status: 'ok' } };
const validateCartItems = vi.fn();
let signedIn = false;
let isMainSite = true;
let opayEnabled = false;

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ isMainSite }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: signedIn ? buyer : null, isAuthenticated: signedIn, isLoading: false }) }));
vi.mock('@/context/CartContext', () => ({
  useCart: () => ({ cartState: { cartArray: [item] }, cartStatus: 'loaded', validateCartItems }),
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

function walletResponse(balance: number) {
  return Response.json({ success: true, data: { balance } });
}

function mockCheckoutRequests({ wallet }: { wallet?: () => Response | Promise<Response> } = {}) {
  const initialize = vi.fn((_path: string, _body: unknown) => Response.json({
    success: true, data: { reference: 'checkout-fixture', authorizationUrl: '#test-payment' },
  }));
  const debit = vi.fn(() => Response.json({ success: false, message: 'Test debit' }, { status: 400 }));
  vi.mocked(fetchWithAuth).mockImplementation(async (url, init) => {
    const path = new URL(String(url), window.location.origin).pathname;
    if (path === '/api/addresses') return Response.json({ data: { addresses: [{
      _id: 'saved-address', state: 'FCT - Abuja', city: 'Abuja Municipal', addressLine1: 'Test street',
      coordinates: { lat: coordinates.latitude, lng: coordinates.longitude },
    }] } });
    if (path === '/api/wallet' && wallet) return wallet();
    if (path === '/api/shipping/calculate') return roadQuote(2500);
    if (path === '/api/wallet/pay' || path === '/api/gift-cards/pay-checkout') return debit();
    if (path.endsWith('/initialize') && typeof init?.body === 'string') return initialize(path, JSON.parse(init.body));
    throw new Error(`Unexpected checkout request ${url}`);
  });
  return { initialize, debit };
}

async function renderCheckout() {
  const view = render(<CheckoutPage />);
  await act(async () => {});
  return view;
}

async function resolveDeliveryQuote() {
  await act(async () => { await vi.advanceTimersByTimeAsync(350); });
}

function radio(name: RegExp) {
  return screen.getByRole('radio', { name }) as HTMLInputElement;
}

async function clickPay(name: string) {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
}

beforeEach(() => {
  vi.useFakeTimers();
  signedIn = false;
  isMainSite = true;
  opayEnabled = false;
  item.price = 171_200;
  validateCartItems.mockReset().mockResolvedValue(cartValidation);
  vi.mocked(fetchWithAuth).mockReset();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('/shipping/lgas')
    ? Response.json({ success: true, data: ['Abuja Municipal'] })
    : Response.json({ enabled: opayEnabled })));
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
  window.history.replaceState(null, '', '/');
  vi.useRealTimers();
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

  await renderCheckout();
  await resolveDeliveryQuote();
  expect(screen.queryByRole('radio', { name: /opay/i })).toBeNull();
  await clickPay('Pay ₦173,700');
  expect(initialize).toHaveBeenCalledTimes(1);
  const [query] = quotes.mock.calls.at(-1)!;
  expect(initialize.mock.calls[0][0]).toMatchObject({ amount: 173_700, checkout: {
    shipping: { state: query.get('state'), lga: query.get('lga'), coordinates },
    shippingFee: 2500, shippingInfo: { source: 'google', baseFee: 2500 },
  } });
  expect(query.get('lat')).toBe(String(coordinates.latitude));
  expect(query.get('lon')).toBe(String(coordinates.longitude));
  expect(query.get('checkout')).toBe('true');

  await resolveDeliveryQuote();
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Same-day delivery', { selector: 'strong' })).toBeTruthy();
  await clickPay('Pay ₦174,700');
  expect(window.location.hash).toBe('#test-payment');
  expect(initialize.mock.calls[1][0]).toMatchObject({ amount: 174_700, checkout: { shippingFee: 3500 } });
  expect(JSON.parse(localStorage.getItem('pendingPayment:checkout-fixture')!)).toMatchObject({
    shippingFee: 3500, total: 174_700, formData: { shipping: { coordinates } },
  });
});

it('uses the hosted fallback while the wallet is loading and preserves an explicit hosted choice once funded', async () => {
  signedIn = true;
  let resolveWallet!: (response: Response) => void;
  const pendingWallet = new Promise<Response>(resolve => { resolveWallet = resolve; });
  const { initialize, debit } = mockCheckoutRequests({ wallet: () => pendingWallet });

  await renderCheckout();
  await resolveDeliveryQuote();
  expect(radio(/dh wallet/i).disabled).toBe(true);
  expect(radio(/card or bank transfer/i).checked).toBe(true);
  fireEvent.click(radio(/card or bank transfer/i));

  await act(async () => { resolveWallet(walletResponse(173_700)); });
  expect(radio(/dh wallet/i).disabled).toBe(false);
  expect(radio(/card or bank transfer/i).checked).toBe(true);
  await clickPay('Pay ₦173,700');
  expect(initialize).toHaveBeenCalledWith('/api/payments/korapay/initialize', expect.objectContaining({ amount: 173_700 }));
  expect(debit).not.toHaveBeenCalled();
});

it.each([
  ['unavailable', () => Response.json({ success: false }, { status: 503 })],
  ['below the quoted total', () => walletResponse(173_699.99)],
])('falls back to hosted payment when wallet balance is %s', async (_state, wallet) => {
  signedIn = true;
  const { initialize, debit } = mockCheckoutRequests({ wallet });
  await renderCheckout();
  await resolveDeliveryQuote();

  expect(radio(/dh wallet/i).disabled).toBe(true);
  expect(radio(/card or bank transfer/i).checked).toBe(true);
  await clickPay('Pay ₦173,700');
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(debit).not.toHaveBeenCalled();
});

it('defaults to Wallet once its balance covers the confirmed whole-naira total', async () => {
  signedIn = true;
  const { debit } = mockCheckoutRequests({ wallet: () => walletResponse(173_700) });
  await renderCheckout();
  expect(radio(/dh wallet/i).disabled).toBe(true);
  await resolveDeliveryQuote();

  expect(radio(/dh wallet/i).checked).toBe(true);
  await clickPay('Pay ₦173,700 from Wallet');
  expect(debit).toHaveBeenCalledTimes(1);
});

it('uses the exact hosted amount for a fractional total even when Wallet is funded and Gift Card was selected', async () => {
  signedIn = true;
  item.price = 171_200.2;
  const { initialize, debit } = mockCheckoutRequests({ wallet: () => walletResponse(200_000) });
  await renderCheckout();
  fireEvent.click(radio(/gift card/i));
  expect(radio(/gift card/i).checked).toBe(true);
  await resolveDeliveryQuote();

  expect(screen.getByText('₦200,000 available')).toBeTruthy();
  expect(screen.getAllByText('Available for positive whole-naira totals only')).toHaveLength(2);
  expect(radio(/dh wallet/i).disabled).toBe(true);
  expect(radio(/gift card/i).disabled).toBe(true);
  expect(radio(/card or bank transfer/i).checked).toBe(true);
  expect(screen.getAllByText('₦171,200.20')).toHaveLength(2);
  expect(screen.getAllByText('₦2,500')).toHaveLength(2);
  expect(screen.getByText('₦173,700.20')).toBeTruthy();
  await clickPay('Pay ₦173,700.20');
  expect(initialize).toHaveBeenCalledWith('/api/payments/korapay/initialize', expect.objectContaining({
    amount: 173_700.2, checkout: expect.objectContaining({ shippingFee: 2500 }),
  }));
  expect(debit).not.toHaveBeenCalled();
});

it('stops a wallet debit if the quoted cart changes while payment validation is pending', async () => {
  signedIn = true;
  let resolveValidation!: (result: typeof cartValidation) => void;
  validateCartItems.mockReturnValueOnce(new Promise(resolve => { resolveValidation = resolve; }));
  const { debit, initialize } = mockCheckoutRequests({ wallet: () => walletResponse(200_000) });
  const view = await renderCheckout();
  await resolveDeliveryQuote();
  await clickPay('Pay ₦173,700 from Wallet');
  expect(validateCartItems).toHaveBeenCalledTimes(1);

  item.price = 171_200.25;
  view.rerender(<CheckoutPage />);
  await resolveDeliveryQuote();
  await act(async () => { resolveValidation(cartValidation); });
  expect(screen.getByText('Checkout changed. Review your total and payment method before paying.')).toBeTruthy();
  expect(debit).not.toHaveBeenCalled();
  expect(initialize).not.toHaveBeenCalled();
});

it('keeps OPay available to marketplace guests only when enabled, with stored-value methods gated', async () => {
  opayEnabled = true;
  const { initialize } = mockCheckoutRequests();
  const view = await renderCheckout();
  await resolveDeliveryQuote();
  expect(screen.queryByRole('radio', { name: /dh wallet|gift card/i })).toBeNull();
  expect(radio(/card or bank transfer/i).checked).toBe(true);
  fireEvent.click(radio(/opay/i));
  expect(radio(/opay/i).checked).toBe(true);
  await clickPay('Pay ₦173,700');
  expect(initialize).toHaveBeenCalledWith('/api/payments/opay/initialize', expect.objectContaining({ amount: 173_700 }));

  isMainSite = false;
  view.rerender(<CheckoutPage />);
  expect(screen.queryByRole('radio', { name: /opay/i })).toBeNull();
  expect(radio(/card or bank transfer/i).checked).toBe(true);
});
