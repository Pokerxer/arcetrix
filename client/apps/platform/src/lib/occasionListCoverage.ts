/** "I already have a list" — how far the customer's own bottles go towards the
 * guest plan, per planner category, and how much budget is left (user request,
 * 2 Dec 2026). Pure; display only — prices never enter the request. */
import type { FineCategoryId } from './occasionCategories';

/** Shop category slug (or type) → planner category. The shop splits whisky
 * into scotch/bourbon/irish/…; the planner has one Whisky row. Anything not
 * listed (gift sets, glassware, snacks) belongs to no planner row. */
const SHOP_TO_PLANNER: Record<string, FineCategoryId> = {
  champagne: 'champagne', 'sparkling-wine': 'sparkling-wine', sparkling_wine: 'sparkling-wine',
  'red-wine': 'red-wine', red_wine: 'red-wine', 'rose-wine': 'rose-wine', rose_wine: 'rose-wine',
  'white-wine': 'white-wine', white_wine: 'white-wine',
  'fortified-wine': 'fortified-wine', fortified_wine: 'fortified-wine', 'port-wine': 'fortified-wine',
  beer: 'beer', 'cider-perry': 'cider', cider: 'cider',
  gin: 'gin', vodka: 'vodka', tequila: 'tequila', rum: 'rum', brandy: 'brandy', cognac: 'brandy',
  liqueurs: 'liqueurs', liqueur: 'liqueurs',
  whisky: 'whisky', whiskey: 'whisky', scotch: 'whisky', bourbon: 'whisky', 'irish-whiskey': 'whisky',
  'rye-whiskey': 'whisky', rye_whiskey: 'whisky', 'japanese-whisky': 'whisky', 'world-whisky': 'whisky',
  'sake-rice-wine': 'sake-soju', sake: 'sake-soju', soju: 'sake-soju', shochu: 'sake-soju', baijiu: 'sake-soju',
  'ready-to-drink-cocktails': 'cocktails', cocktail: 'cocktails',
  'soft-drinks': 'soft-drinks', soft_drink: 'soft-drinks', soda: 'soft-drinks',
  'cocktail-mixers': 'mixers', water: 'water', juice: 'juice',
  'yogurt-drink': 'yogurt-drinks', yogurt_drink: 'yogurt-drinks', milk: 'yogurt-drinks',
  'traditional-non-alcoholic-drinks': 'palm-wine', 'fermented-drinks': 'palm-wine', fermented_drink: 'palm-wine',
  coffee: 'coffee-tea', tea: 'coffee-tea', bitters: 'bitters',
  'functional-drinks': 'energy-drinks', functional_drink: 'energy-drinks', syrup: 'syrups',
};

export function plannerKeyForCategory(category: { slug?: string; type?: string } | string | null | undefined): FineCategoryId | undefined {
  if (!category) return undefined;
  if (typeof category === 'string') return SHOP_TO_PLANNER[category.toLowerCase()];
  return SHOP_TO_PLANNER[String(category.slug ?? '').toLowerCase()] ?? SHOP_TO_PLANNER[String(category.type ?? '').toLowerCase()];
}

/** One line of the customer's list, as far as it is known. `volumeMl`
 * missing (cartons with no pack size, unknown size) = counts as on the list
 * but cannot cover any volume. `unitPrice` missing = not priced. */
export type ListEntry = { key?: string; name: string; units: number; volumeMl?: number; unitPrice?: number };

export type CoverageLine = { key: string; label: string; planned: number; onList: number; left: number; extra: number };

/** Per planned category: bottles on the list and bottles still to find, in
 * the plan's own assumed container (beer 330ml) — a 60cl bottle covers 600ml. */
export function listCoverage(lines: Array<{ key: string; label: string; bottles: number }>, unitMl: (key: string) => number, entries: ListEntry[]): { lines: CoverageLine[]; others: ListEntry[] } {
  const planned = new Set(lines.map(line => line.key));
  return {
    lines: lines.map(line => {
      const mine = entries.filter(entry => entry.key === line.key);
      const coveredMl = mine.reduce((sum, entry) => sum + (entry.volumeMl ? entry.units * entry.volumeMl : 0), 0);
      const size = unitMl(line.key);
      const neededMl = line.bottles * size;
      const left = Math.max(0, Math.ceil((neededMl - coveredMl) / size - 1e-9));
      const extra = Math.max(0, Math.floor((coveredMl - neededMl) / size + 1e-9));
      return { key: line.key, label: line.label, planned: line.bottles, onList: mine.reduce((sum, entry) => sum + entry.units, 0), left, extra };
    }),
    others: entries.filter(entry => !entry.key || !planned.has(entry.key)),
  };
}

/** List cost so far and what is left of the budget (negative = over). */
export function listBudget(entries: ListEntry[], cap: number | undefined): { cost: number; unpriced: number; cap?: number; left?: number } {
  const cost = entries.reduce((sum, entry) => sum + (entry.unitPrice ? entry.unitPrice * entry.units : 0), 0);
  const unpriced = entries.filter(entry => !entry.unitPrice).length;
  return cap && cap > 0 ? { cost, unpriced, cap, left: cap - cost } : { cost, unpriced };
}

type PricedSize = { label: string; volumeMl?: number; price: number; packSize?: number; packPrice?: number };

/** One list line → a coverage entry. `sizeLabel` picks the size (case-
 * insensitive); cartons kept as written ("pack size to confirm") count as on
 * the list but cover no volume and carry no price. Pack prices apply once the
 * line reaches the pack size (same rule as the cart). */
export function listEntry(name: string, candidate: { category?: string; sizes: PricedSize[] } | null | undefined, sizeLabel: string | undefined, units: number, unit?: string): ListEntry {
  const count = Number.isFinite(units) && units > 0 ? Math.round(units) : 0;
  const key = candidate?.category;
  if (!candidate || unit === 'cases') return { name, units: count, ...(key ? { key } : {}) };
  const wanted = String(sizeLabel ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const size = candidate.sizes.find(entry => entry.label.toLowerCase() === wanted);
  if (!size) return { name, units: count, ...(key ? { key } : {}) };
  const unitPrice = size.packPrice && size.packSize && count >= size.packSize ? size.packPrice : size.price;
  return { name, units: count, ...(key ? { key } : {}), ...(size.volumeMl ? { volumeMl: size.volumeMl } : {}), ...(unitPrice > 0 ? { unitPrice } : {}) };
}
