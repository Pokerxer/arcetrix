import { packRate, packSplit, productLineCost, type PlanningOffer } from './occasionBudgetPlan';
import { byValue, perMl, type FitRow } from './occasionBudgetFit';

/** One category of the customer's current list: what they have chosen (or
 * the default rows) and every offer the sample has for it. Pure data. */
export type SavingCategory = { key: string; label: string; rows: FitRow[]; offers: PlanningOffer[] };

/** `brand`: a cheaper brand covering the same volume (same subcategory or
 * brand preferred — see `match`). `size`: the same product
 * in a better-value bottle size. `merge`: pour the volume onto a cheaper brand
 * already on the list (one brand fewer). `case`: rounding up to whole cases
 * (or to the pack-rate threshold) costs no more — same or less money, more
 * bottles. */
export type SavingKind = 'brand' | 'size' | 'merge' | 'case';
export type SavingIdea = {
  id: string; kind: SavingKind; key: string; label: string;
  from: PlanningOffer; fromUnits: number;
  /** The offer that receives the volume (`from` itself for a case deal). */
  to: PlanningOffer;
  /** Units of `to` this idea buys — for `merge`, the units ADDED to the row
   * already on the list; for `case`, the new total for the row. */
  toUnits: number;
  saving: number;
  /** Volume beyond what `from` covered (never less: no drinks are lost). */
  extraMl: number;
  match: SavingMatch;
};

const kobo = (naira: number) => Math.round(naira * 100);
const SIZE = /\b\d+(?:\.\d+)?\s?(?:ml|cl|l|ltr|litres?|liters?)\b/g;
/** Product identity without its size: "Jameson 75cl" ≈ "Jameson 1L". */
export const productName = (name: string) => name.toLowerCase().replace(SIZE, ' ').replace(/[^a-z0-9]+/g, ' ').trim();

/** How close a swap stays to the drink it replaces: the same product (any
 * size), its catalogue subcategory, its brand — or `other` (only the planner
 * category is shared). Missing ids never match. */
export type SavingMatch = 'product' | 'subcategory' | 'brand' | 'other';
export function matchOf(from: PlanningOffer, to: PlanningOffer): SavingMatch {
  if (productName(to.name) === productName(from.name)) return 'product';
  if (from.subCategory && from.subCategory === to.subCategory) return 'subcategory';
  if (from.brand && from.brand === to.brand) return 'brand';
  return 'other';
}
/** Ranking tier: real savings within the subcategory/brand first, then other
 * cheaper products in the category, then zero-cost case round-ups. */
const tier = (idea: SavingIdea) => idea.saving <= 0 ? 2 : idea.match === 'other' ? 1 : 0;

/** Every idea for one row, best saving first. Volume is never reduced: each
 * idea covers at least the bottles' volume it replaces. Same subcategory or
 * brand first (`matchOf`), then the rest of the category. */
function rowIdeas(category: SavingCategory, row: FitRow): SavingIdea[] {
  const from = row.offer;
  const volume = row.units * from.volumeMl;
  const was = kobo(productLineCost(from, row.units));
  const ideas: SavingIdea[] = [];
  const base = { key: category.key, label: category.label, from, fromUnits: row.units };

  // Round up to whole cases, or to the pack-rate threshold, when it costs no
  // more — whichever saves most (more bottles first on a tie).
  const split = packSplit(from, row.units);
  const rate = packRate(from);
  const ups = [split && split.bottles > 0 ? Math.ceil(row.units / split.packSize!) * split.packSize! : 0, rate && row.units < rate.threshold ? rate.threshold : 0]
    .filter(up => up > row.units && up <= from.stock)
    .map(up => ({ up, now: kobo(productLineCost(from, up)) }))
    .filter(({ now }) => now <= was)
    .sort((a, b) => a.now - b.now || b.up - a.up);
  if (ups.length) {
    const { up, now } = ups[0];
    ideas.push({ ...base, id: `${category.key}:${from.id}:case`, kind: 'case', to: from, toUnits: up, saving: (was - now) / 100, extraMl: (up - row.units) * from.volumeMl, match: 'product' });
  }

  for (const to of byValue(category.offers)) {
    if (to.id === from.id || perMl(to) >= perMl(from)) continue;
    const units = Math.ceil(volume / to.volumeMl - 1e-9);
    const held = category.rows.find(entry => entry.offer.id === to.id && entry.units > 0);
    const have = held?.units ?? 0;
    if (have + units > to.stock) continue;
    const cost = kobo(productLineCost(to, have + units)) - kobo(productLineCost(to, have));
    if (was - cost < 100) continue;
    const kind: SavingKind = held ? 'merge' : productName(to.name) === productName(from.name) ? 'size' : 'brand';
    ideas.push({ ...base, id: `${category.key}:${from.id}:${to.id}`, kind, to, toUnits: units, saving: (was - cost) / 100, extraMl: units * to.volumeMl - volume, match: matchOf(from, to) });
  }
  return ideas.sort((a, b) => tier(a) - tier(b) || b.saving - a.saving || a.id.localeCompare(b.id));
}

/** "Ways to save" for the customer's list: at most one idea per chosen row,
 * none touching the same bottle twice, so every listed idea can be applied
 * together and the savings simply add up. Swaps within the same subcategory
 * or brand come first (and win a row over a bigger unrelated saving), then
 * other cheaper products, biggest saving first in each. Zero-cost
 * case round-ups (more bottles, same money) are kept after real savings. */
export function savingIdeas(categories: SavingCategory[]): SavingIdea[] {
  const candidates = categories.flatMap(category => category.rows
    .filter(row => row.units > 0 && row.offer.price > 0)
    .flatMap(row => rowIdeas(category, row)))
    .sort((a, b) => tier(a) - tier(b) || b.saving - a.saving || b.extraMl - a.extraMl || a.id.localeCompare(b.id));
  const touched = new Set<string>();
  const chosen: SavingIdea[] = [];
  for (const idea of candidates) {
    const from = `${idea.key}:${idea.from.id}`, to = `${idea.key}:${idea.to.id}`;
    if (touched.has(from) || touched.has(to)) continue;
    touched.add(from); touched.add(to);
    chosen.push(idea);
  }
  return chosen;
}

/** The rows each touched category ends with after `ideas` — and the bottles
 * removed — ready to write as picks. Categories no idea touches are omitted. */
export function applySavings(categories: SavingCategory[], ideas: SavingIdea[]): Array<{ key: string; rows: FitRow[]; removed: string[] }> {
  return categories.flatMap(category => {
    const mine = ideas.filter(idea => idea.key === category.key);
    if (!mine.length) return [];
    let rows = category.rows.filter(row => row.units > 0).map(row => ({ ...row }));
    const removed: string[] = [];
    for (const idea of mine) {
      if (idea.kind === 'case') { rows = rows.map(row => row.offer.id === idea.from.id ? { ...row, units: idea.toUnits } : row); continue; }
      rows = rows.filter(row => row.offer.id !== idea.from.id);
      removed.push(idea.from.id);
      const held = rows.find(row => row.offer.id === idea.to.id);
      if (held) held.units += idea.toUnits; else rows.push({ offer: idea.to, units: idea.toUnits });
    }
    return [{ key: category.key, rows, removed }];
  });
}

/** Current catalogue price of the list (priced rows only). */
export const listCost = (categories: SavingCategory[]) =>
  categories.reduce((sum, category) => sum + category.rows.reduce((inner, row) => inner + (row.offer.price > 0 ? kobo(productLineCost(row.offer, row.units)) : 0), 0), 0) / 100;

/** "Apply all", repeated until no idea is left: applying one round can open
 * another (two dear brands cannot both fold onto the same cheap one in one
 * round). Returns the final rows per touched category, every removed bottle,
 * and the exact saving (list cost before − after). Rounds are bounded. */
export function allSavings(categories: SavingCategory[]): { entries: Array<{ key: string; rows: FitRow[]; removed: string[] }>; saving: number; rounds: number } {
  let current = categories;
  const removed = new Map<string, Set<string>>();
  let rounds = 0;
  for (; rounds < 10; rounds += 1) {
    const ideas = savingIdeas(current);
    if (!ideas.length) break;
    const applied = new Map(applySavings(current, ideas).map(entry => [entry.key, entry]));
    for (const entry of applied.values()) {
      const set = removed.get(entry.key) ?? new Set<string>();
      entry.removed.forEach(id => set.add(id));
      removed.set(entry.key, set);
    }
    current = current.map(category => applied.has(category.key) ? { ...category, rows: applied.get(category.key)!.rows } : category);
  }
  const entries = current.filter(category => removed.has(category.key) || category.rows !== categories.find(entry => entry.key === category.key)?.rows)
    .map(category => ({ key: category.key, rows: category.rows, removed: [...(removed.get(category.key) ?? [])].filter(id => !category.rows.some(row => row.offer.id === id)) }));
  return { entries, saving: (Math.round(listCost(categories) * 100) - Math.round(listCost(current) * 100)) / 100, rounds };
}
