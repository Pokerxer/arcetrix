// client/apps/platform/src/components/Product/Detail/BoughtTogether.test.tsx
// Audit 2026-12-05 (Jameson bundle): the bundle must never preselect an add-on
// whose price is unknown, must exclude unpurchasable complements, must price
// the base line at the shopper's EXACT selected variant (70cl at ₦26,000, not
// the advertised 20cl at ₦8,200), and must compute an accurate total.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import BoughtTogether, { sumBundlePrice, bundleOfferOf, bundleOfferPrice } from './BoughtTogether';
import { useMerchandising } from '@/components/Merchandising/useMerchandising';
import { useCart } from '@/context/CartContext';
import { useModalCartContext } from '@/context/ModalCartContext';
import type { MerchandisingProduct } from '@/components/Merchandising/useMerchandising';
import type { ProductType } from '@/types/product.types';

vi.mock('@/components/Merchandising/useMerchandising', () => ({
  fireSponsoredClick: vi.fn(),
  useMerchandising: vi.fn(),
}));
vi.mock('@/context/CartContext', () => ({ useCart: vi.fn() }));
vi.mock('@/context/ModalCartContext', () => ({ useModalCartContext: vi.fn() }));

/** Server-stamped purchasable offer on a recommendation card. */
const offerOf = (id: string, price: number | null) => ({
  subProductId: `sub-${id}`,
  tenantId: `tenant-${id}`,
  vendorName: `Seller ${id}`,
  sizeId: `size-${id}`,
  sizeLabel: '70cl',
  isFrom: false,
  price,
  currency: 'NGN',
});

const complement = (
  id: string,
  purchasableOffer: ReturnType<typeof offerOf> | null
): MerchandisingProduct =>
  ({ _id: id, name: `Add-on ${id}`, slug: `add-on-${id}`, images: [], purchasableOffer }) as unknown as MerchandisingProduct;

/** Jameson-shaped base product: 20cl @ ₦8,200 advertised, 70cl @ ₦26,000 selected. */
const product = {
  _id: 'p1',
  name: 'Base Bottle',
  slug: 'base-bottle',
  images: [],
  availableAt: [
    {
      _id: 'sub-base',
      tenant: { _id: 'tenant-base', name: 'Seller A' },
      sizes: [
        { _id: 'size-20cl', size: '20cl', stock: 3, pricing: { websitePrice: 8200 } },
        { _id: 'size-70cl', size: '70cl', stock: 5, pricing: { websitePrice: 26000 } },
      ],
    },
  ],
} as unknown as ProductType;

/** The shopper's exact page selection (Detail/index.tsx passes this down). */
const selected70cl = {
  size: '70cl',
  sizeId: 'size-70cl',
  subProductId: 'sub-base',
  tenantId: 'tenant-base',
  vendorName: 'Seller A',
  price: 26000,
  label: '70cl',
};

const merchData = (boughtTogether: MerchandisingProduct[]) => ({
  data: { productId: 'p1', context: 'pdp', boughtTogether, crossSells: [], upSells: [] },
  loading: false,
});

const setupContext = () => {
  const addToCart = vi.fn();
  const openModalCart = vi.fn();
  (useCart as ReturnType<typeof vi.fn>).mockReturnValue({ addToCart });
  (useModalCartContext as ReturnType<typeof vi.fn>).mockReturnValue({ openModalCart });
  return { addToCart, openModalCart };
};

// The shop config runs without `globals: true`, so RTL auto-cleanup never
// fires — clean up explicitly (same pattern as DrinkKit.test.tsx).
afterEach(cleanup);

describe('sumBundlePrice', () => {
  it('sums the base price with the purchasable offers of selected complements', () => {
    const selected = [complement('a', offerOf('a', 500)), complement('b', offerOf('b', 1000))];
    expect(sumBundlePrice(2000, selected)).toBe(3500);
  });
  it('returns null when the base price is unknown', () => {
    expect(sumBundlePrice(null, [complement('a', offerOf('a', 500))])).toBeNull();
  });
  it('returns null when a selected complement has no purchasable offer price', () => {
    expect(sumBundlePrice(2000, [complement('x', offerOf('x', null))])).toBeNull();
    expect(sumBundlePrice(2000, [complement('x', null)])).toBeNull();
  });
});

describe('bundleOfferOf / bundleOfferPrice', () => {
  it('rejects offers missing the purchasable variant identity', () => {
    expect(bundleOfferOf(complement('x', null))).toBeNull();
    expect(bundleOfferOf(complement('x', offerOf('x', 500)))).not.toBeNull();
    expect(bundleOfferPrice(complement('x', offerOf('x', null)))).toBeNull();
    expect(bundleOfferPrice(complement('x', offerOf('x', 500)))).toBe(500);
  });
});

describe('BoughtTogether', () => {
  it('prices the base line at the shopper’s EXACT selected variant (70cl ₦26,000, never the advertised 20cl ₦8,200)', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500))])
    );
    setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    const baseRow = within(screen.getByText('Base Bottle').closest('li') as HTMLElement);
    expect(baseRow.getByText('₦26,000')).toBeTruthy();
    expect(baseRow.getByText(/· 70cl/)).toBeTruthy();
    expect(screen.queryByText('₦8,200')).toBeNull();
    expect(screen.queryByText(/From/)).toBeNull();
  });

  it('updates the base line when the PDP selection changes (20cl → ₦8,200)', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500))])
    );
    setupContext();
    render(
      <BoughtTogether
        product={product}
        selectedSize={{ ...selected70cl, size: '20cl', sizeId: 'size-20cl', price: 8200, label: '20cl' }}
      />
    );
    expect(screen.getByText('₦8,200')).toBeTruthy();
    expect(screen.queryByText('₦26,000')).toBeNull();
  });

  it('shows an accurate computed bundle total for selected lines', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500)), complement('glass', offerOf('glass', 1500))])
    );
    setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    expect(screen.getByText('₦28,000')).toBeTruthy(); // 26,000 + 500 + 1,500
  });

  it('unchecking an add-on removes its price from the total', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500)), complement('glass', offerOf('glass', 1500))])
    );
    setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    fireEvent.click(screen.getByLabelText('Include Add-on glass'));
    expect(screen.getByText('₦26,500')).toBeTruthy(); // 26,000 + 500
  });

  it('never preselects an unpriced add-on and never renders a bare dash (Price unavailable)', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500)), complement('glass', offerOf('glass', null))])
    );
    const { addToCart } = setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    const glass = screen.getByLabelText('Include Add-on glass') as HTMLInputElement;
    expect(glass.disabled).toBe(true);
    expect(glass.checked).toBe(false);
    expect(screen.getAllByText('Price unavailable').length).toBeGreaterThan(0);
    expect(screen.queryByText('—')).toBeNull();
    expect(screen.queryByText(/varies by seller/i)).toBeNull();
    // The total stays accurate without the unpriced line.
    expect(screen.getByText('₦26,500')).toBeTruthy();
    // "Add selected" only adds the priced, selected lines.
    fireEvent.click(screen.getByRole('button', { name: /add selected/i }));
    const names = addToCart.mock.calls.map((c) => c[0].name);
    expect(names).toContain('Add-on tonic');
    expect(names).not.toContain('Add-on glass');
  });

  it('excludes complements with no purchasable offer entirely (sold out)', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500)), complement('glass', null)])
    );
    setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    expect(screen.queryByText('Add-on glass')).toBeNull();
    expect(screen.getByText('Add-on tonic')).toBeTruthy();
  });

  it('hides the bundle when no purchasable complement exists', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('glass', null), complement('syrup', offerOf('syrup', null))])
    );
    const { container } = render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    expect(container.innerHTML).toBe('');
  });

  it('adds the EXACT selected base variant and each add-on’s resolved offer to the cart', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500))])
    );
    const { addToCart } = setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    fireEvent.click(screen.getByRole('button', { name: /add selected/i }));

    const [baseCall, addOnCall] = addToCart.mock.calls;
    // Base: same ids as the page selection — size, sizeId, subProductId, seller.
    expect(baseCall[0].name).toBe('Base Bottle');
    expect(baseCall[1]).toBe('70cl');
    expect(baseCall[4]).toBe('tenant-base');
    expect(baseCall[6]).toBe('size-70cl');
    expect(baseCall[7]).toBe('sub-base');
    // Add-on: the stamped offer's bottle and seller, priced by the offer.
    expect(addOnCall[0].name).toBe('Add-on tonic');
    expect(addOnCall[0].availableAt[0]._id).toBe('sub-tonic');
    expect(addOnCall[0].availableAt[0].tenant._id).toBe('tenant-tonic');
    expect(addOnCall[0].availableAt[0].sizes[0]._id).toBe('size-tonic');
    expect(addOnCall[0].availableAt[0].sizes[0].pricing.websitePrice).toBe(500);
    expect(addOnCall[6]).toBe('size-tonic');
    expect(addOnCall[7]).toBe('sub-tonic');
  });

  it('adds selected items through the cart and opens the mini-cart', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(
      merchData([complement('tonic', offerOf('tonic', 500))])
    );
    const { addToCart, openModalCart } = setupContext();
    render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    fireEvent.click(screen.getByRole('button', { name: /add selected/i }));
    const names = addToCart.mock.calls.map((c) => c[0].name);
    expect(names).toContain('Base Bottle');
    expect(names).toContain('Add-on tonic');
    expect(openModalCart).toHaveBeenCalledTimes(1);
  });

  it('renders null when the payload has no complements', () => {
    (useMerchandising as ReturnType<typeof vi.fn>).mockReturnValue(merchData([]));
    setupContext();
    const { container } = render(<BoughtTogether product={product} selectedSize={selected70cl} />);
    expect(container.innerHTML).toBe('');
  });
});
