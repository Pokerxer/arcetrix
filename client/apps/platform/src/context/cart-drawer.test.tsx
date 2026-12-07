import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ModalCart from '@/components/Modal/ModalCart';
import { CartProvider, useCart, type CartItem } from './CartContext';
import { ModalCartProvider, useModalCartContext } from './ModalCartContext';

const auth = { user: null as { _id: string } | null, isAuthenticated: false, isLoading: true };
const request = vi.fn();
const push = vi.fn();
vi.mock('./AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: (...args: unknown[]) => request(...args) }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ isMainSite: true }) }));
vi.mock('@/context/WishlistContext', () => ({ useWishlist: () => ({ addToWishlist: vi.fn() }) }));
vi.mock('@/context/ModalWishlistContext', () => ({ useModalWishlistContext: () => ({ openModalWishlist: vi.fn() }) }));
vi.mock('@/components/Merchandising/CartCrossSellStrip', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const item: Partial<CartItem> = {
  _id: 'p1', name: 'Jameson Original 70cl', price: 26000, quantity: 1,
  cartItemId: 'p1-70cl-V', selectedSize: '70cl', selectedVendor: 'V',
  selectedSizeId: 'size', selectedSubProductId: 'listing', selectedVendorId: 'tenant',
};

function Storefront() {
  const { openModalCart } = useModalCartContext();
  const { addToCart } = useCart();
  return <>
    <button onClick={openModalCart}>Open cart</button>
    <button onClick={() => addToCart(item as CartItem, '70cl', '', 'V', 'tenant', 1, 'size', 'listing')}>
      Add bottle
    </button>
    <ModalCart />
  </>;
}

const storefront = () => <CartProvider><ModalCartProvider><Storefront /></ModalCartProvider></CartProvider>;
const loading = () => screen.queryByRole('status', { name: /loading your cart/i });
const checkout = () => screen.queryByRole('button', { name: /proceed to checkout/i });

function openCart() {
  const trigger = screen.getByRole('button', { name: 'Open cart' });
  trigger.focus();
  fireEvent.click(trigger);
  return trigger;
}

function signIn() {
  auth.user = { _id: 'customer' };
  auth.isAuthenticated = true;
  auth.isLoading = false;
}

beforeEach(() => {
  localStorage.clear();
  Object.assign(auth, { user: null, isAuthenticated: false, isLoading: true });
  request.mockReset();
  push.mockClear();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('cart drawer', () => {
  it('keeps the guest drawer pending even if a bottle is added during auth resolution', () => {
    const view = render(storefront());
    fireEvent.click(screen.getByRole('button', { name: 'Add bottle' }));
    openCart();

    expect(loading()).toBeTruthy();
    expect(checkout()).toBeNull();
    expect(screen.queryByText('Your cart is empty')).toBeNull();

    request.mockResolvedValue({ json: async () => ({ success: false }) });
    auth.isLoading = false;
    view.rerender(storefront());
    expect(screen.getByText(item.name!)).toBeTruthy();
    expect(loading()).toBeNull();
  });

  it('checks stock for signed-in lines that arrive after the drawer opens', async () => {
    let resolveCart!: (response: unknown) => void;
    request.mockImplementation((url: string) => url.endsWith('/api/cart')
      ? new Promise(resolve => { resolveCart = resolve; })
      : Promise.resolve({ json: async () => ({ success: true, data: { items: [
          { subProductId: 'listing', sizeId: 'size', status: 'out_of_stock', available: false },
        ] } }) }));
    signIn();
    render(storefront());
    openCart();

    expect(loading()).toBeTruthy();
    expect(screen.queryByText('Your cart is empty')).toBeNull();
    await act(async () => resolveCart({ ok: true, json: async () => ({ success: true, data: { cart: { items: [item] } } }) }));

    expect(screen.getByText(item.name!)).toBeTruthy();
    expect(loading()).toBeNull();
    expect((screen.getByRole('button', { name: 'Resolve 1 issue first' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('allows checkout after removing the unavailable line from a mixed cart', async () => {
    const stockedItem = {
      ...item, name: 'Stocked bottle', cartItemId: 'p2-70cl-V', selectedSubProductId: 'stocked-listing',
    };
    auth.isLoading = false;
    localStorage.setItem('drinksharbour_cart:guest', JSON.stringify({
      cartArray: [item, stockedItem], savedAt: Date.now(), expiryDays: 7,
    }));
    request.mockResolvedValue({ json: async () => ({ success: true, data: { items: [
      { subProductId: 'listing', sizeId: 'size', status: 'out_of_stock', available: false },
      { subProductId: 'stocked-listing', sizeId: 'size', status: 'ok', available: true },
    ] } }) });
    render(storefront());
    openCart();

    const blocked = await screen.findByRole('button', { name: 'Resolve 1 issue first' });
    expect((blocked as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Remove unavailable' }));

    expect(screen.getByText(stockedItem.name)).toBeTruthy();
    const proceed = await screen.findByRole('button', { name: 'Proceed to Checkout' });
    expect((proceed as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(proceed);
    expect(push).toHaveBeenCalledWith('/checkout');
  });

  it('wraps reverse Tab from the dialog itself and restores focus on Escape', () => {
    auth.isLoading = false;
    render(storefront());
    const trigger = openCart();
    const drawer = screen.getByRole('dialog', { name: 'Shopping cart' });
    const continueButton = screen.getByRole('button', { name: 'Continue Shopping' });

    expect(document.activeElement).toBe(drawer);
    fireEvent.keyDown(drawer, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(continueButton);
    fireEvent.keyDown(continueButton, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close cart' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps keyboard focus in Clear Cart and cancels it before closing the drawer', () => {
    auth.isLoading = false;
    localStorage.setItem('drinksharbour_cart:guest', JSON.stringify({
      cartArray: [item], savedAt: Date.now(), expiryDays: 7,
    }));
    request.mockResolvedValue({ json: async () => ({ success: false }) });
    render(storefront());
    const opener = openCart();
    const clear = screen.getByRole('button', { name: 'Clear cart' });
    clear.focus();
    fireEvent.click(clear);

    const confirm = screen.getByRole('alertdialog', { name: 'Clear Cart?' });
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(confirm.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear All' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(document.activeElement).toBe(clear);
    expect(screen.getByRole('dialog', { name: 'Shopping cart' })).toBeTruthy();
    fireEvent.keyDown(clear, { key: 'Escape' });
    expect(document.activeElement).toBe(opener);
  });

  it('closes the resolved empty drawer and routes Continue Shopping to the catalogue', async () => {
    auth.isLoading = false;
    render(storefront());
    openCart();
    fireEvent.click(screen.getByRole('button', { name: 'Continue Shopping' }));
    expect(push).toHaveBeenCalledWith('/shop');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Shopping cart' })).toBeNull());
  });
});
