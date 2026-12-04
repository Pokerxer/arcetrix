/**
 * Review step "Add to cart and pay" (3 Dec 2026) — the pure half. Turns the
 * review rows (both build modes) into storefront cart lines, and says why any
 * row cannot go in the cart so the customer can hand it to our team instead.
 *
 * NO PRICES LEAVE THIS FILE. A cart line is identity + quantity only
 * (product, seller listing, size row); the cart prices it from the product
 * page payload and checkout re-prices it on the server. Planner estimates
 * never reach the cart.
 *
 * Tests: occasionCartLines.test.cjs (same folder).
 */
import { purchaseLimits } from '../components/Product/Detail/purchase-quantity';
import type { BottleUnit } from './weddingBottleList';

/** Review row fields this file reads (a subset of wizardReview's ReviewProduct). */
export type CartSourceRow = {
  id: string;
  name: string;
  size: string;
  quantity: number;
  unit: BottleUnit;
  status: 'picked' | 'assumed' | 'listed' | 'source';
  href?: string;
  /** Assumed rows: the suggested brands the estimate uses (offer id
   * `sellerListingId:sizeId`, bottles in that brand's own size). */
  basis?: Array<{ id: string; name: string; units: number; href?: string }>;
  /** An Extras-step shop product (glasses, snacks…): counted in items. */
  item?: boolean;
};

/** One row the cart could take — resolved against the live product page. */
export type CartWant = {
  /** Review row id = the request item id (`auto-product-<offer>`, `bottle-N`, …). */
  id: string;
  name: string;
  quantity: number;
  unit: BottleUnit;
  /** Product page slug; absent for a brand pick whose page was never loaded. */
  slug?: string;
  /** Suggestions mode: the exact listing picked, `sellerListingId:sizeId`. */
  offerId?: string;
  /** Own list: the size label written on the row ("Bottle 600ml"). */
  sizeLabel?: string;
  /** A suggested brand standing in for an assumed row: the review row's id. */
  rowId?: string;
  /** Extras product with no size label: any sellable size of it will do. */
  anySize?: boolean;
  item?: boolean;
};

export type CartBlockReason = 'not-in-shop' | 'brand-to-choose' | 'pack-size' | 'out-of-stock' | 'short-stock' | 'size-gone' | 'unreadable';

export type CartBlocked = { id: string; name: string; quantity: number; unit: BottleUnit; reason: CartBlockReason; /** short-stock: what the shop holds. */ available?: number; /** A suggested brand: its review row (= request item id). */ rowId?: string; /** Counted in items, not bottles. */ item?: boolean };

export const BLOCK_REASON_TEXT: Record<CartBlockReason, string> = {
  'not-in-shop': 'Not found in the shop — our team will source it',
  'brand-to-choose': 'Brand not chosen yet — our team picks it',
  'pack-size': 'Carton with an unknown pack size — our team confirms it',
  'out-of-stock': 'Out of stock right now — our team will source it',
  'short-stock': 'Not enough in stock — our team will source it',
  'size-gone': 'That size is no longer listed — our team will source it',
  'unreadable': 'Could not check this product — our team will confirm it',
};

/** "/product/heineken?seller=a&size=b" → "heineken". */
export function slugFromHref(href: string | undefined): string | undefined {
  const match = String(href ?? '').match(/^\/product\/([^/?#]+)/);
  if (!match) return undefined;
  try { return decodeURIComponent(match[1]); } catch { return match[1]; }
}

/** Review rows → what can be tried in the cart, and what goes straight to our
 * team (no shop product, brand not chosen, carton of unknown size). Rows with
 * no quantity are skipped. */
export function cartWants(rows: CartSourceRow[]): { wants: CartWant[]; blocked: CartBlocked[] } {
  const wants: CartWant[] = [];
  const blocked: CartBlocked[] = [];
  for (const row of rows) {
    const quantity = Math.floor(Number(row.quantity) || 0);
    if (quantity < 1) continue;
    const base = { id: row.id, name: row.name, quantity, unit: row.unit, ...(row.item ? { item: true } : {}) };
    if (row.status === 'source') { blocked.push({ ...base, reason: 'not-in-shop' }); continue; }
    if (row.status === 'assumed') {
      // Brand not chosen: buy the suggested brands the estimate uses — the
      // same bottles Review shows. No usable brands → our team picks.
      const brands = (row.basis ?? []).filter(brand => Math.floor(Number(brand.units) || 0) >= 1);
      if (!brands.length || row.unit === 'cases' || !brands.every(brand => brand.id.includes(':'))) { blocked.push({ ...base, reason: 'brand-to-choose' }); continue; }
      for (const brand of brands) {
        const slug = slugFromHref(brand.href);
        wants.push({ id: `${row.id}::${brand.id}`, name: brand.name, quantity: Math.floor(Number(brand.units)), unit: 'bottles', ...(slug ? { slug } : {}), offerId: brand.id, rowId: row.id });
      }
      continue;
    }
    if (row.unit === 'cases') { blocked.push({ ...base, reason: 'pack-size' }); continue; }
    const slug = slugFromHref(row.href);
    if (row.status === 'picked') {
      const offerId = row.id.startsWith('auto-product-') ? row.id.slice('auto-product-'.length) : '';
      if (!offerId.includes(':')) { blocked.push({ ...base, reason: 'unreadable' }); continue; }
      wants.push({ ...base, ...(slug ? { slug } : {}), offerId });
      continue;
    }
    if (!slug) { blocked.push({ ...base, reason: 'not-in-shop' }); continue; }
    wants.push({ ...base, slug, ...(row.size.trim() ? { sizeLabel: row.size.trim() } : row.item ? { anySize: true } : {}) });
  }
  return { wants, blocked };
}

/** The product page fields this file reads (structural, so tests need no app types). */
export type CartSize = {
  _id?: string; size?: string; displayName?: string; colorName?: string;
  stock?: number; availableStock?: number; availability?: string; inStock?: boolean;
  minOrderQuantity?: number; maxOrderQuantity?: number;
  pricing?: { websitePrice?: number; currency?: string };
};
export type CartSeller = { _id?: string; tenant?: { _id?: string; name?: string }; sizes?: CartSize[] };
export type CartProduct = { _id?: string; id?: string; slug?: string; isGiftPackaging?: boolean; availableAt?: CartSeller[] };

/** Everything `addToCart` needs for one line: the listing, never a price. */
export type CartLine<P extends CartProduct = CartProduct> = {
  id: string;
  name: string;
  quantity: number;
  product: P;
  seller: CartSeller & { _id: string; tenant: { _id: string; name: string } };
  size: CartSize & { _id: string; size: string };
};

const norm = (value: string | undefined) => String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/** A size row the storefront would sell: in stock, NGN, a shop price present,
 * no minimum above one (the same gate as the merchandising offers). The price
 * is only checked for presence — the cart reads it from the listing itself. */
function sellable(seller: CartSeller, size: CartSize) {
  const limits = purchaseLimits(size);
  const price = size.pricing?.websitePrice;
  const ok = Boolean(seller._id && seller.tenant?._id && seller.tenant.name && size._id && size.size) &&
    limits.canBuy && limits.min <= 1 && typeof price === 'number' && Number.isFinite(price) && price > 0 &&
    (!size.pricing?.currency || size.pricing.currency === 'NGN');
  return { ok, max: limits.max };
}

/** One wanted row + its live product page → a cart line, or the reason it
 * stays with our team. A picked brand must find its exact listing; an own-list
 * row matches its size label (displayName or size), preferring a listing that
 * covers the whole quantity. Never splits a row between cart and team. */
export function resolveCartLine<P extends CartProduct>(want: CartWant, product: P | null | undefined):
  { ok: true; line: CartLine<P> } | { ok: false; blocked: CartBlocked } {
  const fail = (reason: CartBlockReason, available?: number) => ({ ok: false as const, blocked: { id: want.id, name: want.name, quantity: want.quantity, unit: want.unit, reason, ...(available !== undefined ? { available } : {}), ...(want.item ? { item: true } : {}) } });
  if (!product || !(product._id || product.id) || product.isGiftPackaging) return fail('unreadable');
  const rows = (product.availableAt ?? []).flatMap(seller => (seller.sizes ?? []).map(size => ({ seller, size, ...sellable(seller, size) })));
  const matching = want.offerId
    ? rows.filter(row => `${row.seller._id}:${row.size._id}` === want.offerId)
    : want.anySize ? rows
    : rows.filter(row => want.sizeLabel !== undefined && [row.size.displayName, row.size.size].some(label => label && norm(label) === norm(want.sizeLabel)));
  if (!matching.length) return fail('size-gone');
  const open = matching.filter(row => row.ok);
  if (!open.length) return fail('out-of-stock');
  const enough = open.filter(row => row.max >= want.quantity);
  if (!enough.length) return fail('short-stock', Math.max(...open.map(row => row.max)));
  // Several sellers: keep the listing with the most stock (deterministic; the
  // cart and checkout price whichever listing it is).
  const best = [...enough].sort((a, b) => b.max - a.max || String(a.seller._id).localeCompare(String(b.seller._id)))[0];
  return { ok: true, line: { id: want.id, name: want.name, quantity: want.quantity, product,
    seller: best.seller as CartLine['seller'], size: best.size as CartLine['size'] } };
}

/** Every want's outcome → the cart lines and what stays with our team, in
 * the review's row order. Each product stands on its own: every suggested
 * brand that resolves goes in the cart, and only the ones that cannot (out of
 * stock, size gone…) are listed for our team, tagged with their review row.
 * `rowsInCart` counts review rows with at least one product in the cart. */
export function settleCart<L extends { id: string }>(rows: CartSourceRow[], wants: CartWant[], blocked: CartBlocked[],
  resolved: Map<string, { line?: L; blocked?: CartBlocked }>): { lines: L[]; blocked: CartBlocked[]; rowsInCart: number } {
  const lines: L[] = [];
  const left = [...blocked];
  const inCart = new Set<string>();
  for (const want of wants) {
    const outcome = resolved.get(want.id);
    const rowId = want.rowId ?? want.id;
    if (outcome?.line) { lines.push(outcome.line); inCart.add(rowId); continue; }
    left.push({ ...(outcome?.blocked ?? { id: want.id, name: want.name, quantity: want.quantity, unit: want.unit, reason: 'unreadable' as const }), ...(want.rowId ? { rowId: want.rowId } : {}) });
  }
  const order = new Map(rows.map((row, index) => [row.id, index]));
  left.sort((a, b) => (order.get(a.rowId ?? a.id) ?? 0) - (order.get(b.rowId ?? b.id) ?? 0));
  return { lines, blocked: left, rowsInCart: inCart.size };
}

/** The review rows' ids that stay with our team, for a request that carries
 * only those lines. */
export function remainingItemIds(blocked: CartBlocked[]): Set<string> {
  return new Set(blocked.map(entry => entry.rowId ?? entry.id));
}
