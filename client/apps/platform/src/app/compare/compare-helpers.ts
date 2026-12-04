/**
 * Pure helpers for /compare. Kept free of React so `node --test` covers them.
 */

const BLANK = '—';

/** A standard wine/spirits bottle — the unit "price per 75cl" normalises to. */
export const STANDARD_BOTTLE_ML = 750;

type Rated = { rating?: unknown; rate?: unknown; averageRating?: unknown };

/** Catalogue cards carry `averageRating`; older snapshots carry `rating`/`rate`. */
export function ratingOf(p: Rated): number {
  for (const value of [p.averageRating, p.rating, p.rate]) {
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
}

/** ABV label. Missing ABV is unknown, never "Non-alcoholic". */
export function abvText(p: { abv?: unknown; isAlcoholic?: unknown }): string {
  const abv = Number(p.abv);
  if (p.abv != null && p.abv !== '' && Number.isFinite(abv) && abv > 0) return `${abv}% ABV`;
  if (p.isAlcoholic === false || (p.abv != null && p.abv !== '' && abv === 0)) return 'Non-alcoholic';
  return BLANK;
}

/** Price normalised to a 75cl bottle, or null when price or volume is unknown. */
export function pricePer75cl(price: unknown, volumeMl: unknown): number | null {
  const p = Number(price);
  const v = Number(volumeMl);
  if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(v) || v <= 0) return null;
  return (p / v) * STANDARD_BOTTLE_ML;
}

/** True when every product has the same known volume (raw prices are then comparable). */
export function sameVolume(products: Array<{ volumeMl?: unknown }>): boolean {
  const volumes = products.map((p) => Number(p.volumeMl));
  return volumes.every((v) => Number.isFinite(v) && v > 0 && v === volumes[0]);
}

/** Readable label for a slug-like value: "stone_fruit" → "Stone fruit". */
export function readableLabel(value: unknown): string {
  const text = String(value ?? '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : '';
}

/** Full taste list from `flavorProfile`, falling back to legacy `flavors[].name`. */
export function tasteList(p: { flavorProfile?: unknown; flavors?: unknown }): string {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: unknown) => {
    const label = readableLabel(raw);
    if (label && !seen.has(label.toLowerCase())) { seen.add(label.toLowerCase()); out.push(label); }
  };
  if (Array.isArray(p.flavorProfile)) p.flavorProfile.forEach(push);
  if (!out.length && Array.isArray(p.flavors)) {
    p.flavors.forEach((f) => push(f && typeof f === 'object' ? (f as { name?: unknown }).name : null));
  }
  return out.length ? out.join(', ') : BLANK;
}

/** A row is worth showing only when at least one product has a value for it. */
export function rowHasData(values: string[]): boolean {
  return values.some((v) => v.trim() !== '' && v !== BLANK);
}

type Size = { _id?: string; size?: string; stock?: number | null };
type Offer = { _id?: string; tenant?: { _id?: string; name?: string } | null; sizes?: Size[] | null };

/**
 * The vendor + size to add to the cart: the first offer that has a size in
 * stock; when nothing reports stock, the first offer's first size.
 */
export function purchasableOffer<T extends Offer>(offers: T[] | null | undefined): { offer: T; size: Size | undefined } | null {
  const list = Array.isArray(offers) ? offers : [];
  for (const offer of list) {
    const size = (offer.sizes || []).find((s) => (s.stock || 0) > 0);
    if (size) return { offer, size };
  }
  return list[0] ? { offer: list[0], size: list[0].sizes?.[0] } : null;
}

/** Draft for the Ask AI assistant: "Help me choose between A, B and C." */
export function chooseBetweenPrompt(names: string[]): string {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length < 2) return '';
  const list = clean.length === 2 ? `${clean[0]} and ${clean[1]}` : `${clean.slice(0, -1).join(', ')} and ${clean[clean.length - 1]}`;
  return `Help me choose between ${list}. Which suits me best, and why?`;
}

/** Subcategory name; a bare id string (unpopulated ref) has no readable name. */
export function subCategoryName(p: { subCategory?: unknown }): string {
  const sc = p.subCategory;
  if (sc && typeof sc === 'object') {
    const name = String((sc as { name?: unknown }).name ?? '').trim();
    if (name) return name;
  }
  return BLANK;
}
