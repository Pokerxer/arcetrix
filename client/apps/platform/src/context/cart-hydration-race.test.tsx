// A guest who adds to cart while the auth check (/api/users/me) is still in
// flight must not lose that line when the cart hydrates from localStorage.
// Live symptom: add on the product page, then add via quick view — the first
// line vanished, because hydration replaced the in-memory cart with storage.
import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, String(v)); },
  removeItem: (k: string) => { memory.delete(k); }, clear: () => memory.clear(),
});
const auth = { user: null, isAuthenticated: false, isLoading: true };
vi.mock('./AuthContext', () => ({ useAuth: () => auth }));
vi.mock('@/lib/gtag', () => ({ addToCartEvent: () => {}, removeFromCartEvent: () => {} }));

import { CartProvider, useCart } from './CartContext';

const KEY = 'drinksharbour_cart:guest';
const product = (id: string) => ({ _id: id, name: id, price: 1000 }) as any;
const stored = () => JSON.parse(localStorage.getItem(KEY) || '{"cartArray":[]}').cartArray.map((i: any) => i._id);

let api: ReturnType<typeof useCart>;
const Probe = () => { api = useCart(); return null; };

describe('guest cart hydration race', () => {
  beforeEach(() => { localStorage.clear(); auth.isLoading = true; });
  afterEach(() => localStorage.clear());

  it('keeps a line added before auth resolved, plus anything already stored', () => {
    localStorage.setItem(KEY, JSON.stringify({
      cartArray: [{ ...product('old'), cartItemId: 'old-75cl-V', quantity: 1, selectedSubProductId: 'so', selectedSizeId: 'zo' }],
      savedAt: Date.now(), expiryDays: 7,
    }));
    const view = render(<CartProvider><Probe /></CartProvider>);
    act(() => { api.addToCart(product('detail'), '75cl', '', 'V', 't', 1, 'z1', 's1'); });

    auth.isLoading = false;
    view.rerender(<CartProvider><Probe /></CartProvider>);
    act(() => { api.addToCart(product('quick'), '70cl', '', 'V', 't', 1, 'z2', 's2'); });

    expect(api.cartState.cartArray.map(i => i._id)).toEqual(['old', 'detail', 'quick']);
    expect(stored()).toEqual(['old', 'detail', 'quick']);
  });
});
