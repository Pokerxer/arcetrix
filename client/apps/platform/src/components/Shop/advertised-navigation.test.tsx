import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import ComparePage from '@/app/compare/page';
import WishlistPage from '@/app/wishlist/page';
import ModalWishlist from '@/components/Modal/ModalWishlist';

const product = vi.hoisted(() => ({
  _id: 'jameson',
  slug: 'jameson-original',
  name: 'Jameson Original',
  images: [{ url: '/placeholder.svg' }],
  priceRange: { min: 3500, max: 26000, originalMin: 10000 },
  availableAt: [{
    sizes: [
      { _id: 'sold-out', size: '10cl', stock: 0, pricing: { websitePrice: 3500 } },
      { _id: 'size-20', size: '20cl', stock: 5, pricing: { websitePrice: 8200 } },
      { _id: 'size-70', size: '70cl', stock: 5, isDefault: true, pricing: { websitePrice: 26000 } },
    ],
  }],
}));
const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/context/WishlistContext', () => ({
  useWishlist: () => ({ wishlistState: { wishlistArray: [product] }, serverItems: [] }),
}));
vi.mock('@/context/CompareContext', () => ({
  useCompare: () => ({
    compareState: { compareArray: [product] }, compareCount: 1, maxCompareLimit: 4, refreshCompareData: vi.fn(),
  }),
}));
vi.mock('@/context/CartContext', () => ({ useCart: () => ({ cartState: { cartArray: [] } }) }));
vi.mock('@/context/ModalCartContext', () => ({ useModalCartContext: () => ({}) }));
vi.mock('@/context/ModalWishlistContext', () => ({
  useModalWishlistContext: () => ({ isModalOpen: true, closeModalWishlist: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
});

const href = '/product/jameson-original?size=size-20';

test('guest wishlist keeps the in-stock variant price and uses one destination from the title and image', () => {
  render(<WishlistPage />);
  expect(screen.getByText('From ₦8,200')).toBeTruthy();
  expect(screen.getByText('· 20cl')).toBeTruthy();
  expect(screen.getByRole('link', { name: product.name }).getAttribute('href')).toBe(href);
  fireEvent.click(screen.getByRole('img', { name: product.name }));
  expect(push).toHaveBeenCalledWith(href);
});

test('wishlist drawer omits a savings claim when the advertised size has no discount', () => {
  render(<ModalWishlist />);
  expect(screen.getByText('From ₦8,200')).toBeTruthy();
  expect(screen.getByText('· 20cl')).toBeTruthy();
  expect(screen.queryByText('₦10,000')).toBeNull();
  fireEvent.click(screen.getByText(product.name));
  expect(push).toHaveBeenCalledWith(href);
});

test('desktop and mobile compare headers link to the size shown in the comparison', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
  render(<ComparePage />);
  const links = screen.getAllByRole('link', { name: product.name });
  expect(links.map(link => link.getAttribute('href'))).toEqual([href, href]);
  expect(screen.getAllByText('From ₦8,200').length).toBeGreaterThan(0);
  expect(screen.getAllByText('· 20cl').length).toBeGreaterThan(0);
});
