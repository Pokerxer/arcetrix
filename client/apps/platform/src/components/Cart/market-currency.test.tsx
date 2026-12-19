import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MarketProvider } from '@/context/MarketContext';
import { LEGACY_NG, LEGACY_PREFERENCE, type StorefrontMarket, type StorefrontPreference } from '@/lib/market/market';
import SizeChoices from '@/components/Product/Detail/SizeChoices';
import PurchaseControls from '@/components/Product/Detail/PurchaseControls';
import { purchaseLimits } from '@/components/Product/Detail/purchase-quantity';
import PackPricingCard from '@/components/Product/PackPricingCard';
import CartDrawerFooter from '@/components/Cart/CartDrawerFooter';
import { useCartDisplayTotals } from '@/components/Cart/useCartDisplayTotals';
import { getEffectiveUnitPrice, type CartItem } from '@/context/CartContext';
import type { VendorSize } from '@/components/Product/Detail/detail-types';

// Product page + cart display conversion (2026-12-17). Rates: 1 NGN = 0.000576 GBP.
const GB: StorefrontMarket = { id: 'GB-ENG', name: 'England', country: 'GB', currency: 'GBP', defaultLocale: 'en-GB', languages: ['en'], preview: true };
const gb = (fx = true): StorefrontPreference => ({
  enabled: true, markets: [LEGACY_NG, GB], market: GB, lang: 'en',
  fx: fx ? { base: 'NGN', rates: { NGN: 1, GBP: 0.000576 }, fetchedAt: '2026-12-17T00:00:00.000Z', source: 'test' } : null,
});

const size = (over: Partial<VendorSize> = {}): VendorSize => ({
  _id: 's1', size: '75cl', displayName: '75cl', stock: 20, availability: 'in_stock', price: 50000, originalPrice: 50000,
  displayPrice: '₦50000', currencySymbol: '₦', currency: 'NGN', minOrderQuantity: 1, ...over,
});

afterEach(cleanup);

describe('product page prices follow the market', () => {
  it('Nigeria keeps the legacy naira size chip', () => {
    const { container } = render(<MarketProvider value={LEGACY_PREFERENCE}><SizeChoices sizes={[size()]} selected="s1" onSelect={() => {}} /></MarketProvider>);
    expect(container.textContent).toContain('₦50,000');
  });

  it('England converts a naira size price and the add-to-cart total', () => {
    const s = size();
    render(<MarketProvider value={gb()}>
      <SizeChoices sizes={[s]} selected="s1" onSelect={() => {}} />
      <PurchaseControls quantity={2} limits={purchaseLimits(s)} adding={false} currency="₦" priceCurrency="NGN"
        total={100000} onChange={() => {}} onAdd={() => {}} />
    </MarketProvider>);
    expect(screen.getByText('£28.80')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Add to cart · £57\.60/ })).toBeTruthy();
  });

  it('England keeps a pound retailer’s own price and converts pack-deal copy', () => {
    const { container } = render(<MarketProvider value={gb()}>
      <SizeChoices sizes={[size({ price: 25, originalPrice: 25, currency: 'GBP', currencySymbol: '£' })]} selected="s1" onSelect={() => {}} />
      <PackPricingCard currencySymbol="₦" priceCurrency="NGN" packUnitPrice={40000} packThreshold={6} packSavingsPct={20}
        normalPrice={50000} quantity={6} packRateActive packThresholdRemaining={0} />
    </MarketProvider>);
    expect(container.textContent).toContain('£25.00');
    expect(container.textContent).toContain('£23.04'); // 40,000 NGN pack price
    expect(container.textContent).not.toContain('₦');
  });
});

const line = (over: Partial<CartItem>): CartItem => ({
  cartItemId: String(Math.random()), quantity: 1, selectedSize: '75cl', selectedColor: '', selectedVendor: 'v', selectedVendorId: 'v',
  selectedSizeId: 's', selectedSubProductId: 'sp', selectedProductId: 'p', price: 0, addedAt: 0, ...over,
} as CartItem);

function Footer({ items }: { items: CartItem[] }) {
  const raw = items.reduce((sum, i) => sum + getEffectiveUnitPrice(i) * (i.quantity || 1), 0);
  const shown = useCartDisplayTotals(items, raw, 0, () => 0);
  return <CartDrawerFooter cartCount={items.length} cartTotal={shown.total} thresholdTotal={raw} totalSavings={shown.savings}
    issueCount={0} validating={false} isMainSite onCheckout={() => {}} onViewFullCart={() => {}} />;
}

describe('cart subtotal converts each line before summing', () => {
  // NGN 50,000 × 2 (£57.60) + GBP 25 (£25.00) + an old line with no currency, read as NGN 10,000 (£5.76).
  const mixed = [
    line({ price: 50000, quantity: 2, currency: 'NGN' }),
    line({ price: 25, currency: 'GBP' }),
    line({ price: 10000 }),
  ];

  it('England: mixed naira + pound cart totals £88.36', () => {
    const { container } = render(<MarketProvider value={gb()}><Footer items={mixed} /></MarketProvider>);
    expect(container.textContent).toContain('£88.36');
    expect(container.textContent).not.toContain('£110,025'); // never the raw sum relabelled
  });

  it('England with no live rate never adds naira to pounds', () => {
    const { container } = render(<MarketProvider value={gb(false)}><Footer items={mixed} /></MarketProvider>);
    expect(container.textContent).toContain('Calculated at checkout');
    expect(container.textContent).not.toMatch(/£\s?110/);
  });

  it('Nigeria keeps the legacy naira subtotal', () => {
    const naira = [line({ price: 50000, quantity: 2 }), line({ price: 10000, currency: 'NGN' })];
    const { container } = render(<MarketProvider value={LEGACY_PREFERENCE}><Footer items={naira} /></MarketProvider>);
    expect(container.textContent).toContain('₦110,000');
  });
});
