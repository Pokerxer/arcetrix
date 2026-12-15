import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CartPage from '@/app/cart/page';
import { CartProvider } from './CartContext';

const auth = { user: null as { _id: string } | null, isAuthenticated: false, isLoading: true };
const request = vi.fn();

vi.mock('./AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: (...args: unknown[]) => request(...args) }));
vi.mock('./TenantContext', () => ({ useTenant: () => ({ isMainSite: true }) }));
vi.mock('./WishlistContext', () => ({ useWishlist: () => ({ addToWishlist: vi.fn() }) }));
vi.mock('./ModalWishlistContext', () => ({ useModalWishlistContext: () => ({ openModalWishlist: vi.fn() }) }));
vi.mock('./FirstOrderPerkContext', () => ({ useFirstOrderPerk: () => ({ perk: null }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/Banner', () => ({ FirstOrderPerkBanner: () => null }));
vi.mock('@/components/Checkout/DeliveryEstimate', () => ({ default: () => null }));
vi.mock('@/components/Procurement/ProcurementActions', () => ({ CopyCartToProcurement: () => null }));
vi.mock('@/components/Merchandising/CartGiftOptions', () => ({ default: () => null }));
vi.mock('@/components/Merchandising/CartCrossSellStrip', () => ({ default: () => null }));
vi.mock('@/components/Merchandising/DrinkKit', () => ({ default: () => null }));
vi.mock('@/components/Shop/RecommendedForYou', () => ({ default: () => null }));

const line = {
  _id: 'p1', slug: 'saved-bottle', name: 'Saved bottle', price: 26000, quantity: 2,
  cartItemId: 'p1-70cl-v', selectedSize: '70cl',
  selectedSizeId: 'size', selectedSubProductId: 'listing', selectedVendorId: 'tenant',
};
const page = () => <CartProvider><CartPage /></CartProvider>;
const validationCalls = () => request.mock.calls.filter(([url]) => url.endsWith('/api/cart/validate'));
const unavailable = () => ({
  success: true,
  data: { items: [{ subProductId: 'listing', sizeId: 'size', status: 'out_of_stock', available: false }] },
});

beforeEach(() => {
  localStorage.clear();
  Object.assign(auth, { user: null, isAuthenticated: false, isLoading: true });
  request.mockReset();
});

afterEach(cleanup);

describe('full cart hydration validation', () => {
  it('validates the saved signed-in lines once the server cart arrives', async () => {
    let resolveCart!: (response: unknown) => void;
    request.mockImplementation((url: string) => {
      if (url.endsWith('/api/cart')) return new Promise(resolve => { resolveCart = resolve; });
      if (url.endsWith('/api/cart/validate')) return Promise.resolve({ json: unavailable });
    });
    Object.assign(auth, { user: { _id: 'customer' }, isAuthenticated: true, isLoading: false });
    render(page());

    expect(screen.getByRole('status', { name: /loading your cart/i })).toBeTruthy();
    expect(validationCalls()).toHaveLength(0);

    await act(async () => {
      resolveCart({ ok: true, json: async () => ({ success: true, data: { cart: { items: [line] } } }) });
    });

    expect(screen.getByText(line.name)).toBeTruthy();
    expect(screen.getByText('Out of Stock')).toBeTruthy();
    expect(screen.getByText('Some items are no longer available')).toBeTruthy();
    const calls = validationCalls();
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0][1].body)).toEqual({
      checkout: false,
      items: [{ subProductId: 'listing', sizeId: 'size', tenantId: 'tenant', quantity: 2, price: 26000 }],
    });
  });

  it.each([false, true])('validates a saved guest cart with initial auth loading=%s', async (isLoading) => {
    auth.isLoading = isLoading;
    localStorage.setItem('drinksharbour_cart:guest', JSON.stringify({
      cartArray: [line], savedAt: Date.now(), expiryDays: 7,
    }));
    request.mockResolvedValue({ json: unavailable });
    const view = render(page());

    if (isLoading) {
      expect(screen.getByRole('status', { name: /loading your cart/i })).toBeTruthy();
      expect(validationCalls()).toHaveLength(0);
      auth.isLoading = false;
      view.rerender(page());
    }

    expect(await screen.findByText('Out of Stock')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(1);
    expect(validationCalls()).toHaveLength(1);
  });

  it('skips validation when the guest cart resolves empty', () => {
    auth.isLoading = false;
    render(page());

    expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });
});
