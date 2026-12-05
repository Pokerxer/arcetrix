import { render, cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';

// Minimal context stubs: RecommendedForYou reads shopping location + auth.
vi.mock('@/context/ShoppingLocationContext', () => ({
  useShoppingLocation: () => ({ location: null, revision: 0 }),
  useOptionalShoppingLocation: () => null,
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false, token: null }),
}));
vi.mock('@/context/CartContext', () => ({
  useCart: () => ({
    cartState: { cartArray: [] },
    addToCart: vi.fn(),
    updateCart: vi.fn(),
    updateQuantity: vi.fn(),
    getCartItemId: vi.fn(() => null),
  }),
}));
vi.mock('@/context/ModalCartContext', () => ({
  useModalCartContext: () => ({ openModalCart: vi.fn() }),
}));
vi.mock('@/context/WishlistContext', () => ({
  useWishlist: () => ({
    addToWishlist: vi.fn(),
    removeFromWishlist: vi.fn(),
    wishlistState: { wishlistArray: [] },
  }),
}));
vi.mock('@/context/ModalWishlistContext', () => ({
  useModalWishlistContext: () => ({ openModalWishlist: vi.fn() }),
}));
vi.mock('@/context/CompareContext', () => ({
  useCompare: () => ({
    addToCompare: vi.fn(),
    removeFromCompare: vi.fn(),
    compareState: { compareArray: [] },
    isInCompare: vi.fn(() => false),
  }),
}));
vi.mock('@/context/ModalCompareContext', () => ({
  useModalCompareContext: () => ({ openModalCompare: vi.fn() }),
}));
vi.mock('@/context/ModalQuickviewContext', () => ({
  useModalQuickviewContext: () => ({ openModalQuickview: vi.fn() }),
}));

// jsdom has no IntersectionObserver; ProductCard's impression tracking needs it.
class IOStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
beforeAll(() => {
  (globalThis as Record<string, unknown>).IntersectionObserver = IOStub as unknown as typeof IntersectionObserver;
});
// ProductCard uses the app router for links.
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => '/',
    useSearchParams: () => new URLSearchParams(),
    useSelectedLayoutSegments: () => [],
    useSelectedLayoutParameter: () => null,
    redirect: vi.fn(),
    notFound: vi.fn(),
  };
});

import RecommendedForYou from '@/components/Shop/RecommendedForYou';

const seedProduct = {
  _id: 'p1',
  id: 'p1',
  name: 'Test Bottle',
  slug: 'test-bottle',
  price: 10000,
  stockInfo: { totalStock: 5 },
  isPublished: true,
};

describe('RecommendedForYou intro prop (key warning reproduction)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterAll(() => {
    delete (globalThis as Record<string, unknown>).IntersectionObserver;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders an intro child from a foreign owner without React key warnings', () => {
    const Owner = () => (
      <RecommendedForYou
        maxItems={12}
        initialProducts={[seedProduct]}
        intro={<div data-testid="intro">Welcome back</div>}
      />
    );
    render(<Owner />);
    expect(document.body.textContent).toContain('Welcome back');
    const errors = vi.mocked(console.error).mock.calls.map(String);
    const keyWarnings = errors.filter((e) => /unique "key" prop/.test(e));
    // Log for debugging when red:
    if (keyWarnings.length) console.log('KEY WARNINGS:', keyWarnings);
    expect(keyWarnings).toHaveLength(0);
  });
});
