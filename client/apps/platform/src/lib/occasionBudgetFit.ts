import { packRate, productLineCost, spreadVolume, type PlanningOffer } from './occasionBudgetPlan';

/** One category the fit works on: the guest plan's volume and the offers it
 * may be bought from. Pure data — no wizard state, no React. */
export type FitCategory = { key: string; label: string; plannedMl: number; offers: PlanningOffer[] };
export type FitRow = { offer: PlanningOffer; units: number };
export type FitLine = { key: string; label: string; plannedMl: number; fittedMl: number; rows: FitRow[]; cost: number };
/** `upgraded`: the full plan fit with room to spare, so brands were stepped up.
 * `full`: the full plan fits only with value brands. `reduced`: volume had to
 * be cut (shown per line). `impossible`: not even one bottle fits. */
export type FitMode = 'upgraded' | 'full' | 'reduced' | 'impossible';
export type FitResult = { lines: FitLine[]; cost: number; budget: number; mode: FitMode };
export type TierId = 'good' | 'better' | 'best';

/** Brands per category in budget fit / tiers — same as the picker's
 * DEFAULT_BRANDS (6 since 2 Dec 2026), so fitting a budget never shrinks the list. */
const BRANDS = 6;
/** Water is cut last: guests run out of wine before they run out of water. */
const PROTECTED = new Set(['water']);
const kobo = (naira: number) => Math.round(naira * 100);

function usable(offers: PlanningOffer[]): PlanningOffer[] {
  return offers.filter(offer => Number.isFinite(offer.price) && offer.price > 0 && Number.isFinite(offer.volumeMl) &&
    offer.volumeMl > 0 && Number.isFinite(offer.stock) && offer.stock > 0);
}

/** Best price per ml an offer can reach: the case rate when a case saves. */
export function perMl(offer: PlanningOffer): number {
  const pack = offer.packSize && offer.packSize > 1 && offer.packPrice && offer.packPrice > 0 && offer.packPrice < offer.packSize * offer.price
    ? offer.packPrice / offer.packSize : offer.price;
  return pack / offer.volumeMl;
}

/** Offers cheapest-per-ml first (id breaks ties so results are stable). */
export function byValue(offers: PlanningOffer[]): PlanningOffer[] {
  return usable(offers).sort((a, b) => perMl(a) - perMl(b) || a.id.localeCompare(b.id));
}

/** Cover `volumeMl` with `offers` (spread by descending weight), respecting
 * stock: a row that runs out pours its remainder onto the cheapest offer with
 * stock left. Then round a row up to whole cases when that costs no more. */
export function fillVolume(volumeMl: number, offers: PlanningOffer[]): FitRow[] {
  if (!(volumeMl > 0) || !offers.length) return [];
  const rows = spreadVolume(volumeMl, offers).map(row => ({ ...row, units: Math.min(row.units, Math.floor(row.offer.stock)) }));
  const covered = () => rows.reduce((sum, row) => sum + row.units * row.offer.volumeMl, 0);
  for (const row of [...rows].sort((a, b) => perMl(a.offer) - perMl(b.offer))) {
    const missing = volumeMl - covered();
    if (missing <= 1e-6) break;
    row.units += Math.min(Math.floor(row.offer.stock) - row.units, Math.ceil(missing / row.offer.volumeMl - 1e-9));
  }
  for (const row of rows) {
    // Round up to whole cases, or to the pack-rate threshold, when that
    // costs no more: more bottles for the same (or less) money.
    const size = row.offer.packSize ?? 0;
    const rate = packRate(row.offer);
    const ups = [size >= 2 && row.units % size ? Math.ceil(row.units / size) * size : 0, rate && row.units < rate.threshold ? rate.threshold : 0];
    for (const up of ups) if (up > row.units && up <= row.offer.stock && productLineCost(row.offer, up) <= productLineCost(row.offer, row.units)) row.units = up;
  }
  return rows.filter(row => row.units > 0);
}

/** Fill with the chosen brands; when their stock cannot cover the volume,
 * bring in the next best-value brands one at a time (never a silent gap). */
function line(category: FitCategory, volumeMl: number, brands: PlanningOffer[]): FitLine {
  const chosen = [...brands];
  const spare = byValue(category.offers).filter(offer => !chosen.some(entry => entry.id === offer.id));
  let rows = fillVolume(volumeMl, chosen);
  const covered = () => rows.reduce((sum, row) => sum + row.units * row.offer.volumeMl, 0);
  while (covered() < volumeMl - 1e-6 && spare.length) {
    chosen.push(spare.shift() as PlanningOffer);
    rows = fillVolume(volumeMl, chosen);
  }
  return { key: category.key, label: category.label, plannedMl: category.plannedMl, rows,
    fittedMl: rows.reduce((sum, row) => sum + row.units * row.offer.volumeMl, 0),
    cost: rows.reduce((sum, row) => sum + productLineCost(row.offer, row.units), 0) };
}

const total = (lines: FitLine[]) => lines.reduce((sum, entry) => sum + kobo(entry.cost), 0);

/** A brand window: `count` consecutive offers starting at `start` in value order. */
function window(category: FitCategory, start: number, count = BRANDS): PlanningOffer[] {
  const ranked = byValue(category.offers);
  const from = Math.max(0, Math.min(start, ranked.length - count));
  return ranked.slice(from, from + count);
}

/** The same full guest-plan volume priced at three brand levels: the
 * cheapest brands, the middle of the sample, and the dearest. Quantities
 * never change between tiers — only which bottles fill them. */
export function tierPlan(categories: FitCategory[], tier: TierId): { lines: FitLine[]; cost: number } {
  const lines = categories.filter(category => usable(category.offers).length && category.plannedMl > 0).map(category => {
    const count = byValue(category.offers).length;
    const start = tier === 'good' ? 0 : tier === 'best' ? count - BRANDS : Math.floor((count - BRANDS) / 2);
    return line(category, category.plannedMl, window(category, start));
  });
  return { lines, cost: total(lines) / 100 };
}

/** How many guests the budget covers at this cost per guest (floor). */
export function guestsCovered(budget: number, cost: number, guests: number): number {
  if (!(budget > 0) || !(cost > 0) || !(guests > 0)) return 0;
  return Math.floor(kobo(budget) / (kobo(cost) / guests));
}

/** Pick products + quantities across every category so the total lands as
 * close to `budget` as possible WITHOUT exceeding it, staying as close to the
 * guest plan as possible:
 *  1. Full plan with the 6 best-value brands, then the single best-value brand
 *     (cheaper brands and cases before any volume is cut).
 *  2. Still over → scale every category's volume by ONE shared factor (the
 *     shortfall is spread proportionally); water is cut only if nothing else
 *     is left to cut.
 *  3. Top up whole bottles, least-covered category first, while they fit.
 *  4. Full plan fits with room → step brands up (smallest increase first)
 *     while the total stays within budget. */
export function budgetFit(categories: FitCategory[], budget: number): FitResult {
  const cap = Number.isFinite(budget) && budget > 0 ? kobo(budget) : 0;
  const live = categories.filter(category => usable(category.offers).length && category.plannedMl > 0);
  const build = (brands: number, scale: number, waterScale: number) => live.map(category =>
    line(category, category.plannedMl * (PROTECTED.has(category.key) ? waterScale : scale), window(category, 0, brands)));
  const result = (lines: FitLine[], mode: FitMode): FitResult => ({ lines, cost: total(lines) / 100, budget, mode });

  const variety = build(BRANDS, 1, 1);
  if (total(variety) <= cap) return upgrade(live, variety, cap, budget);
  const single = build(1, 1, 1);
  if (total(single) <= cap) return result(single, 'full');

  // Largest shared factor that fits (cost rises with volume; 30 halvings ≈ exact).
  const search = (cost: (factor: number) => number) => {
    let low = 0, high = 1;
    for (let step = 0; step < 30; step += 1) {
      const mid = (low + high) / 2;
      if (cost(mid) <= cap) low = mid; else high = mid;
    }
    return low;
  };
  const waterOnly = total(build(1, 0, 1)) <= cap;
  const factor = waterOnly ? search(f => total(build(1, f, 1))) : 0;
  const waterFactor = waterOnly ? 1 : search(f => total(build(1, 0, f)));
  const lines = topUp(build(1, factor, waterFactor), cap);
  return result(lines, lines.some(entry => entry.rows.length) ? 'reduced' : 'impossible');
}

/** Whole bottles back in, least-covered category first, while they fit and
 * the category is still below its plan. */
function topUp(lines: FitLine[], cap: number): FitLine[] {
  let spent = total(lines);
  for (let guard = 0; guard < 10000; guard += 1) {
    const open = lines.filter(entry => entry.fittedMl < entry.plannedMl - 1e-6)
      .sort((a, b) => a.fittedMl / a.plannedMl - b.fittedMl / b.plannedMl || a.key.localeCompare(b.key));
    const added = open.some(entry => {
      const row = entry.rows.filter(candidate => candidate.units < Math.floor(candidate.offer.stock))
        .sort((a, b) => perMl(a.offer) - perMl(b.offer))[0];
      if (!row) return false;
      const extra = kobo(productLineCost(row.offer, row.units + 1)) - kobo(productLineCost(row.offer, row.units));
      if (spent + extra > cap) return false;
      row.units += 1; spent += extra;
      entry.fittedMl += row.offer.volumeMl; entry.cost += extra / 100;
      return true;
    });
    if (!added) break;
  }
  return lines;
}

/** Full plan with room to spare: step one category's brand window up at a
 * time, always the smallest increase that still fits, until none fits. */
function upgrade(categories: FitCategory[], base: FitLine[], cap: number, budget: number): FitResult {
  const starts = categories.map(() => 0);
  let lines = base, upgraded = false;
  for (let guard = 0; guard < 500; guard += 1) {
    let best: { index: number; entry: FitLine; cost: number } | undefined;
    categories.forEach((category, index) => {
      if (starts[index] + BRANDS >= byValue(category.offers).length) return;
      const entry = line(category, category.plannedMl, window(category, starts[index] + 1));
      const cost = total(lines) - kobo(lines[index].cost) + kobo(entry.cost);
      if (cost <= cap && (!best || cost < best.cost)) best = { index, entry, cost };
    });
    if (!best) break;
    const chosen: { index: number; entry: FitLine } = best;
    starts[chosen.index] += 1;
    lines = lines.map((entry, index) => index === chosen.index ? chosen.entry : entry);
    upgraded = true;
  }
  return { lines, cost: total(lines) / 100, budget, mode: upgraded ? 'upgraded' : 'full' };
}
