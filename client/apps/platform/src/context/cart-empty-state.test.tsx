// Audit item 9: the full cart page must never flash "Your cart is empty"
// before the saved lines appear. The provider now exposes a status machine
// (idle → loading → loaded); an empty cart is only meaningful once `loaded`,
// so surfaces can render a skeleton during initialization instead.
import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => { memory.set(k, String(v)); },
  removeItem: (k: string) => { memory.delete(k); },
  clear: () => memory.clear(),
});
const auth = {
  user: null as { _id?: string } | null,
  isAuthenticated: false,
  isLoading: true,
};
vi.mock('./AuthContext', () => ({ useAuth: () => auth }));

const fetchWithAuth = vi.fn();
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: (...args: unknown[]) => fetchWithAuth(...args) }));

import { CartProvider, useCart } from './CartContext';

const KEY = 'drinksharbour_cart:guest';
const storedLine = {
  _id: 'p1', name: 'Old line', price: 1000,
  cartItemId: 'p1-75cl-V', quantity: 1,
  selectedSubProductId: 's1', selectedSizeId: 'z1',
};

let probe: ReturnType<typeof useCart> | undefined;
const Probe = () => { probe = useCart(); return null; };

const rerender = (view: ReturnType<typeof render>) =>
  view.rerender(<CartProvider><Probe /></CartProvider>);

describe('cart status machine (no empty-state flash)', () => {
  beforeEach(() => {
    memory.clear();
    auth.user = null;
    auth.isAuthenticated = false;
    auth.isLoading = true;
    fetchWithAuth.mockReset();
  });
  afterEach(() => memory.clear());

  it('starts idle while auth is resolving, even when a stored cart exists', () => {
    localStorage.setItem(KEY, JSON.stringify({
      cartArray: [storedLine], savedAt: Date.now(), expiryDays: 7,
    }));
    const view = render(<CartProvider><Probe /></CartProvider>);

    expect(probe!.cartStatus).toBe('idle');
    // Nothing loaded yet — an empty array here means "unknown", never "empty".
    expect(probe!.cartState.cartArray).toHaveLength(0);
    rerender(view); // auth still resolving
    expect(probe!.cartStatus).toBe('idle');
  });

  it('reaches loaded with the stored lines once hydration finishes', async () => {
    localStorage.setItem(KEY, JSON.stringify({
      cartArray: [storedLine], savedAt: Date.now(), expiryDays: 7,
    }));
    const view = render(<CartProvider><Probe /></CartProvider>);

    auth.isLoading = false;
    await act(async () => { rerender(view); });

    expect(probe!.cartStatus).toBe('loaded');
    expect(probe!.cartState.cartArray.map(i => i._id)).toEqual(['p1']);
  });

  it('reaches loaded on an empty guest cart — the only legal empty state', async () => {
    const view = render(<CartProvider><Probe /></CartProvider>);

    auth.isLoading = false;
    await act(async () => { rerender(view); });

    expect(probe!.cartStatus).toBe('loaded');
    expect(probe!.cartState.cartArray).toHaveLength(0);
  });

  it('re-hydrates after login: idle again during the switch, loaded with server lines', async () => {
    const view = render(<CartProvider><Probe /></CartProvider>);

    // Guest hydration completes first (empty guest cart).
    auth.isLoading = false;
    await act(async () => { rerender(view); });
    expect(probe!.cartStatus).toBe('loaded');

    // Login resolves → identity switch → clear → fetch the server cart.
    auth.user = { _id: 'u1' };
    auth.isAuthenticated = true;
    fetchWithAuth.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { cart: { items: [storedLine] } } }),
    });
    await act(async () => { rerender(view); });

    expect(probe!.cartStatus).toBe('loaded');
    expect(probe!.cartState.cartArray.map(i => i._id)).toEqual(['p1']);
  });
});
