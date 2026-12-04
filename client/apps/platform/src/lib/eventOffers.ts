import { purchasableOffers, productId, type Offer } from '@/components/Merchandising/offers';
import type { ProductType } from '@/types/product.types';
import { FINE_CATEGORIES, fineToGroup, type FineCategoryId } from './occasionCategories';

/**
 * Marketplace connection for the /events planner: live purchasable offers
 * (product, seller, size, NGN price) mapped onto the fine drink categories,
 * plus deterministic allocation of each category's recommended quantity
 * across its offers. Categories without live offers become specification
 * lines for the sourcing workspace.
 */

/** Fine category → shop search category slug (unknown slugs simply yield no offers). */
const SHOP_CATEGORY: Partial<Record<FineCategoryId, string>> = {
  champagne: 'champagne', 'sparkling-wine': 'sparkling-wines',
  'red-wine': 'wine', 'white-wine': 'wine',
  beer: 'beer', gin: 'gin', vodka: 'vodka', tequila: 'tequila',
  whisky: 'whisky', rum: 'rum', liqueurs: 'liqueurs', cocktails: 'cocktails',
  'soft-drinks': 'soft-drinks', water: 'water', juice: 'juice',
  'malt-drinks': 'malt', 'energy-drinks': 'energy-drinks', mixers: 'mixers', syrups: 'mixers',
};

export type PricedOffer = {
  offerKey: string;
  productId: string;
  slug: string;
  name: string;
  brand?: string;
  size: string;
  sizeId?: string;
  sellerId?: string;
  sellerName?: string;
  price: number;
  volume?: number;
  /** The full marketplace product — the cart and procurement actions use it directly. */
  product: ProductType;
};

function toPricedOffer(offer: Offer): PricedOffer {
  const id = productId(offer.product);
  return {
    offerKey: `${id}:${offer.size._id}`,
    productId: id,
    slug: offer.product.slug,
    name: offer.product.name,
    ...(offer.product.brand?.name ? { brand: offer.product.brand.name } : {}),
    size: offer.size.size,
    ...(offer.size._id ? { sizeId: offer.size._id } : {}),
    ...(offer.seller.tenant?._id ? { sellerId: offer.seller.tenant._id } : {}),
    ...(offer.seller.tenant?.name ? { sellerName: offer.seller.tenant.name } : {}),
    price: offer.price,
    ...(offer.volume ? { volume: offer.volume } : {}),
    product: offer.product,
  };
}

const query = (slug: string) => new URLSearchParams({
  category: slug, fields: 'card', inStock: 'true', isGiftPackaging: 'false',
  limit: '6', searchMode: 'text', useEmbeddings: 'false',
});

/** Live offers keyed by fine category; only purchasable, in-stock NGN offers. */
export async function loadEventOffers(fineIds: FineCategoryId[]): Promise<Partial<Record<FineCategoryId, PricedOffer[]>>> {
  const origin = process.env.NEXT_PUBLIC_API_URL;
  if (!origin) return {};
  const slugs = [...new Set(fineIds.map(id => SHOP_CATEGORY[id]).filter((slug): slug is string => Boolean(slug)))];
  const buckets = await Promise.all(slugs.map(async slug => {
    try {
      const response = await fetch(`${origin}/api/products/search?${query(slug)}`, { signal: AbortSignal.timeout(3500) });
      if (!response.ok) return [slug, [] as PricedOffer[]] as const;
      const body: { data?: { products?: ProductType[] } } = await response.json();
      const products = Array.isArray(body.data?.products) ? body.data!.products! : [];
      const offers = products
        .filter(product => !product.isGiftPackaging && (slug !== 'non-alcoholic' ||
          (product.abv === 0 || (product.abv == null && product.isAlcoholic === false))))
        .flatMap(purchasableOffers).slice(0, 6).map(toPricedOffer);
      return [slug, offers] as const;
    } catch {
      return [slug, [] as PricedOffer[]] as const;
    }
  }));
  const bySlug = new Map(buckets);
  const mapped: Partial<Record<FineCategoryId, PricedOffer[]>> = {};
  for (const category of FINE_CATEGORIES) {
    const list = bySlug.get(SHOP_CATEGORY[category.id] ?? '');
    if (list?.length) mapped[category.id] = list;
  }
  return mapped;
}

export type EventLine = {
  key: FineCategoryId;
  label: string;
  quantity: number;
  offer?: PricedOffer;
};

/** Largest-remainder allocation with a 1-bottle floor when the requirement covers the offers. */
export function allocateRequirement(requirement: number, offers: PricedOffer[]): EventLine[] {
  if (requirement < 1 || !offers.length) return [];
  const members = offers.slice(0, 6);
  const floor = requirement >= members.length ? 1 : 0;
  const base = Math.floor((requirement - members.length * floor) / members.length) + floor;
  let remainder = requirement - base * members.length;
  return members.map(offer => {
    const quantity = Math.max(0, base + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder--;
    return { key: '' as FineCategoryId, label: '', quantity, offer };
  });
}

export const lineTotal = (line: EventLine) => (line.offer ? line.offer.price * line.quantity : 0);
export const linesSubtotal = (lines: EventLine[]) => lines.reduce((sum, line) => sum + lineTotal(line), 0);

/** Budget tracker: stated naira budget against the computed spend. */
export function budgetTracker(budgetRaw: string, subtotal: number): { budget: number | null; remaining: number | null; status: 'none' | 'on-track' | 'over' } {
  const budget = /^\d+$/.test(budgetRaw.trim()) ? Number(budgetRaw) : null;
  if (budget === null || budget <= 0) return { budget: null, remaining: null, status: 'none' };
  const remaining = budget - subtotal;
  return { budget, remaining, status: remaining >= 0 ? 'on-track' : 'over' };
}

export const eventGroup = (id: FineCategoryId) => fineToGroup(id);
