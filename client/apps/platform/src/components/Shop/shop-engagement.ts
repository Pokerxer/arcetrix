/**
 * Pure helpers for the shop-page engagement pieces (Stage 3 of the storefront
 * engagement redesign). Kept free of React so `node --test` can cover them.
 */

export type TasteChip = { label: string; flavors: string[] };

/**
 * Taste chips under the shop toolbar. Each chip sets the existing `?flavor=`
 * param to a group of `flavorProfile` enum values (server/models/Product.js);
 * the search API matches a flavor name against `flavorProfile` as well as the
 * `flavors` refs. Every group was checked against the live catalogue
 * (2026-12-01) and returns products.
 */
export const TASTE_CHIPS: TasteChip[] = [
  { label: 'Smooth', flavors: ['smooth', 'creamy', 'round', 'balanced'] },
  { label: 'Sweet', flavors: ['sweet', 'honey', 'caramel', 'vanilla', 'chocolate'] },
  { label: 'Fruity', flavors: ['fruity', 'berry', 'tropical'] },
  { label: 'Citrus & fresh', flavors: ['citrus', 'lemon', 'lime', 'fresh'] },
  { label: 'Dry & crisp', flavors: ['dry', 'crisp', 'mineral'] },
  { label: 'Spicy', flavors: ['spicy', 'spice', 'peppery'] },
  { label: 'Smoky', flavors: ['smoky', 'peaty'] },
];

function flavorSet(value: string | null | undefined): string[] {
  return [...new Set(String(value ?? '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean))].sort();
}

/** The chip whose flavour group exactly matches `?flavor=`, if any. */
export function activeTasteChip(flavorParam: string | null | undefined): string | null {
  const current = flavorSet(flavorParam).join(',');
  if (!current) return null;
  const chip = TASTE_CHIPS.find((c) => flavorSet(c.flavors.join(',')).join(',') === current);
  return chip ? chip.label : null;
}

/**
 * URL for clicking a chip: selects it (replacing any other flavour filter) or,
 * when it is already active, clears the flavour filter. Always drops `page`,
 * since page 4 of the old result set means nothing for the new one.
 */
export function tasteChipHref(pathname: string, search: string, label: string): string {
  const params = new URLSearchParams(search);
  const chip = TASTE_CHIPS.find((c) => c.label === label);
  const wasActive = activeTasteChip(params.get('flavor')) === label;
  params.delete('page');
  if (!chip || wasActive) params.delete('flavor');
  else params.set('flavor', chip.flavors.join(','));
  const qs = params.toString();
  return `${pathname}${qs ? `?${qs}` : ''}`;
}

/**
 * "Under ₦25k" chip beside the taste chips. It sets the existing `?maxPrice=`
 * param, which the search API applies BEFORE pagination (since 2026-12-03), so
 * totals and every page reflect it. Same budget as the homepage shelf tab.
 */
export const BUDGET_CHIP = { label: 'Under ₦25k', maxPrice: 25000 } as const;

/** On when the URL caps the price at exactly the chip's budget with no lower bound. */
export function budgetChipActive(search: string): boolean {
  const params = new URLSearchParams(search);
  const max = params.get('maxPrice');
  const min = params.get('minPrice');
  return max !== null && Number(max) === BUDGET_CHIP.maxPrice && (min === null || !min.trim() || Number(min) === 0);
}

/**
 * URL for clicking the budget chip: sets `maxPrice` (and drops any `minPrice`,
 * the chip means "anything under") or, when active, clears the price filter.
 * Other params survive; `page` is always dropped.
 */
export function budgetChipHref(pathname: string, search: string): string {
  const params = new URLSearchParams(search);
  const wasActive = budgetChipActive(search);
  params.delete('page');
  params.delete('minPrice');
  if (wasActive) params.delete('maxPrice');
  else params.set('maxPrice', String(BUDGET_CHIP.maxPrice));
  const qs = params.toString();
  return `${pathname}${qs ? `?${qs}` : ''}`;
}

/** The occasion-planner banner sits after this many products. */
export const PLANNER_INSERT_AFTER = 8;

/**
 * Splits a grid page around the planner banner. The banner only goes in when
 * products follow it — on a short page it would just be a footer.
 */
export function splitForPlanner<T>(products: T[], after = PLANNER_INSERT_AFTER): [T[], T[]] {
  if (products.length <= after) return [products, []];
  return [products.slice(0, after), products.slice(after)];
}

const REQUEST_MAX = 200;

/** WhatsApp draft for "Can't find your bottle?" — the existing WhatsApp order desk. */
export function bottleRequestMessage(query: string): string {
  const wanted = query.replace(/\s+/g, ' ').trim().slice(0, REQUEST_MAX);
  return wanted
    ? `Hi DrinksHarbour! I couldn't find this in the shop. Can you source it for me? ${wanted}`
    : "Hi DrinksHarbour! I couldn't find a drink in the shop. Can you source it for me?";
}

export type RecentTrayItem = { id: string; name: string; slug: string; image: string | null };

function imageOf(item: any): string | null {
  const candidates = [
    item?.primaryImage?.url,
    Array.isArray(item?.images) ? item.images[0]?.url : undefined,
    Array.isArray(item?.thumbImage) ? item.thumbImage[0] : undefined,
  ];
  const url = candidates.find((u) => typeof u === 'string' && u.trim());
  return url ? String(url) : null;
}

/**
 * Recently viewed products from the `drinksharbour_recently_viewed`
 * localStorage entry the product page writes. Anything malformed is skipped;
 * an item needs a slug to be linkable.
 */
export function recentTrayItems(raw: string | null | undefined, max = 6): RecentTrayItem[] {
  if (!raw) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const items: RecentTrayItem[] = [];
  for (const item of parsed as any[]) {
    const id = String(item?._id ?? item?.id ?? '');
    const slug = typeof item?.slug === 'string' ? item.slug.trim() : '';
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!id || !slug || !name || seen.has(id)) continue;
    seen.add(id);
    items.push({ id, name, slug, image: imageOf(item) });
    if (items.length >= max) break;
  }
  return items;
}
