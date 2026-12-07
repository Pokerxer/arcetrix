import { render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ShopClient from '@/app/shop/ShopClient';

vi.mock('next/navigation', () => ({
  usePathname: () => '/shop',
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams('sale=true'),
}));
vi.mock('@/context/ProcurementContext', () => ({ useProcurement: () => ({ organization: null }) }));
vi.mock('@/context/ShoppingLocationContext', () => ({ useShoppingLocation: () => ({ location: null, revision: 0 }) }));
vi.mock('@/context/AccountShopInterests', () => ({ useAccountShopInterests: () => null }));
vi.mock('@/components/Shop', () => ({ default: () => null }));
vi.mock('@/components/Shop/ShopHeroBanner', () => ({ default: () => null }));
vi.mock('@/components/Shop/ShopHeroCarousel', () => ({ default: () => null }));
vi.mock('@/components/Shop/RecommendedForYou', () => ({ default: () => null }));

const size = (_id: string, label: string, stock: number, websitePrice: number, originalWebsitePrice: number) => ({
  _id, size: label, stock, pricing: { websitePrice, originalWebsitePrice },
});

const deal = (slug: string, price: number, original: number) => ({
  _id: slug,
  slug,
  name: slug,
  priceRange: { min: 3500, max: 172000 },
  availableAt: [{
    isOnSale: true,
    saleType: 'percentage',
    saleDiscountValue: 36,
    sizes: [
      size('large', '450cl', 5, 172000, 270000),
      size('sold-out', '10cl', 0, 3500, 5000),
      size('small/20', '20cl', 5, price, original),
    ],
  }],
});

test('Biggest Savings ranks and links the variant whose price and discount it displays', () => {
  render(<ShopClient initialProducts={[
    deal('reserve', 9000, 10000),
    deal('jameson', 8200, 10000),
    deal('sale-only-on-larger-bottle', 8000, 8000),
  ]} />);

  const links = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/product/'));
  expect(links.map((link) => link.getAttribute('href'))).toEqual([
    '/product/jameson?size=small%2F20',
    '/product/reserve?size=small%2F20',
  ]);
  const jameson = within(links[0]);
  expect(jameson.getByText('From ₦8,200')).toBeTruthy();
  expect(jameson.getByText('· 20cl')).toBeTruthy();
  expect(jameson.getByText('₦10,000')).toBeTruthy();
  expect(jameson.getByText('-18%')).toBeTruthy();
});
