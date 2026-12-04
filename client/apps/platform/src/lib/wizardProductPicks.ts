import { productAllocation, productLineCost, spreadVolume, type PlanningOffer } from './occasionBudgetPlan';
import { servingSize } from './occasionQuantityPlan';
import { livePlanLines, picksFor } from './wizardLivePlan';
import type { FitCategory } from './occasionBudgetFit';
import type { FineSuggestedLine } from './wizardQuantities';
import type { FineCategoryId } from './occasionCategories';
import type { WizardState } from './wizardState';

/** Brands the picker starts with before the customer chooses (user rule,
 * 2 Dec 2026: up to 6; was 3). A small category gets fewer — a brand that
 * would get 0 bottles is not listed. More brands are one tap away. */
export const DEFAULT_BRANDS = 6;

export type PickRow = { offer: PlanningOffer; units: number };

/** A picked product the current sample no longer carries (restored plan,
 * search result after the term was cleared): identity only, no price. */
function offerFromPick(id: string, pick: WizardState['productPicks'][string]): PlanningOffer {
  return { key: pick.key, id, name: pick.name, volumeMl: pick.volumeMl, price: 0, stock: Number.MAX_SAFE_INTEGER };
}

/** The rows the picker shows for one category: the customer's picks when they
 * have made any, else the default allocation over the first sample brands. */
export function chosenRows(state: WizardState, line: FineSuggestedLine, sample: PlanningOffer[], known: Record<string, PlanningOffer> = {}): PickRow[] {
  const picked = picksFor(state, line.key);
  if (picked.length) {
    const byId = new Map([...sample, ...Object.values(known)].map(offer => [offer.id, offer]));
    return picked.map(({ id, pick, quantity }) => ({ offer: byId.get(id) ?? offerFromPick(id, pick), units: quantity }));
  }
  const { servingMl, unitMl } = servingSize(line.key, state.sparklingService);
  return productAllocation({ key: line.key, label: line.label, alcoholic: line.alcoholic, servings: line.bottles * unitMl / servingMl,
    servingMl, unitMl, units: line.bottles, math: '' }, sample.filter(offer => offer.key === line.key), DEFAULT_BRANDS)
    .filter(row => row.units > 0);
}

/** The volume the category must cover: the customer's picked bottles when
 * they have chosen, else the recommended units in the assumed container. */
export function targetMl(state: WizardState, line: FineSuggestedLine, rows: PickRow[]): number {
  if (picksFor(state, line.key).length) return rows.reduce((sum, row) => sum + row.units * row.offer.volumeMl, 0);
  return line.bottles * servingSize(line.key, state.sparklingService).unitMl;
}

/** Identity + quantity patch for a category's rows. Every product in the
 * category is written (removed ones as 0) so the saved picks are the whole
 * list — never one edited row with the rest silently dropped. No prices. */
function patchFor(state: WizardState, key: string, rows: PickRow[], removed: string[] = [], edit?: string): Pick<WizardState, 'productQuantities' | 'productPicks'> {
  const productQuantities = { ...state.productQuantities };
  const productPicks = { ...state.productPicks };
  for (const [id, pick] of Object.entries(productPicks)) if (pick.key === key && !rows.some(row => row.offer.id === id)) productQuantities[id] = 0;
  for (const id of removed) productQuantities[id] = 0;
  for (const { offer, units } of rows) {
    const edited = state.productPicks[offer.id]?.edited || edit === offer.id;
    productPicks[offer.id] = { key: key as FineCategoryId, name: offer.name.slice(0, 120), volumeMl: offer.volumeMl, ...(edited ? { edited: true } : {}) };
    productQuantities[offer.id] = Math.max(0, Math.floor(units));
  }
  return { productQuantities, productPicks };
}

/** Rows the customer set by hand (stepper or typed) while their picks are live. */
function editedIds(state: WizardState, key: string): Set<string> {
  return new Set(picksFor(state, key).filter(entry => entry.pick.edited).map(entry => entry.id));
}

/** Tap a brand: add it (or remove it — never the last one) and re-spread the
 * category's volume over the chosen set, so the list still covers the plan.
 * Quantities the customer set by hand are kept: only the rest of the volume
 * is spread over the other brands. When hand-set rows already cover it all,
 * the others stay as they are and a newly added brand starts at one bottle. */
export function togglePatch(state: WizardState, line: FineSuggestedLine, rows: PickRow[], offer: PlanningOffer) {
  const selected = rows.some(row => row.offer.id === offer.id);
  if (selected && rows.length === 1) return null;
  const locked = editedIds(state, line.key);
  const kept = rows.filter(row => row.offer.id !== offer.id && locked.has(row.offer.id));
  const others = rows.filter(row => row.offer.id !== offer.id && !locked.has(row.offer.id));
  const free = selected ? others.map(row => row.offer) : [...others.map(row => row.offer), offer];
  const rest = targetMl(state, line, rows) - kept.reduce((sum, row) => sum + row.units * row.offer.volumeMl, 0);
  const spread = rest > 0 && free.length ? spreadVolume(rest, free)
    : [...others, ...(selected ? [] : [{ offer, units: 1 }])];
  const order = (selected ? rows.map(row => row.offer).filter(entry => entry.id !== offer.id) : [...rows.map(row => row.offer), offer]).map(entry => entry.id);
  const next = [...kept, ...spread].sort((a, b) => order.indexOf(a.offer.id) - order.indexOf(b.offer.id));
  return patchFor(state, line.key, next, selected ? [offer.id] : []);
}

/** Stepper (or typed quantity) on one brand: snapshot every shown row,
 * change just that one, and mark it hand-set so adding or removing another
 * brand later keeps it. */
export function quantityPatch(state: WizardState, line: FineSuggestedLine, rows: PickRow[], offerId: string, units: number) {
  return patchFor(state, line.key, rows.map(row => row.offer.id === offerId ? { ...row, units: Math.max(0, units) } : row), [], offerId);
}

/** Switch one brand to another size of the same product: the new size takes
 * the row's place, covers the same volume (rounded up, at least one bottle)
 * and counts as hand-set; the old size is zeroed. No prices travel. */
export function sizePatch(state: WizardState, line: FineSuggestedLine, rows: PickRow[], fromId: string, to: PlanningOffer) {
  const next = rows.map(row => row.offer.id !== fromId ? row
    : { offer: to, units: Math.max(1, Math.ceil(row.units * row.offer.volumeMl / to.volumeMl - 1e-9)) });
  return patchFor(state, line.key, next, fromId === to.id ? [] : [fromId], to.id);
}

/** Back to the recommendation: clear this category's picks and forget which
 * quantities were set by hand. */
export function resetPatch(state: WizardState, key: string) {
  const productQuantities = { ...state.productQuantities };
  const productPicks = { ...state.productPicks };
  for (const [id, pick] of Object.entries(state.productPicks)) if (pick.key === key) {
    productQuantities[id] = 0;
    if (pick.edited) { const { edited: _edited, ...rest } = pick; productPicks[id] = rest; }
  }
  return { productQuantities, productPicks };
}

/** Whole-plan catalogue estimate over every category's shown rows: cost
 * (packs first), what case pricing saved, and drinks with no price yet. */
export function planEstimate(state: WizardState, lines: FineSuggestedLine[], sample: PlanningOffer[], known: Record<string, PlanningOffer> = {}) {
  let cost = 0, savings = 0;
  const unpriced: string[] = [];
  for (const line of lines.filter(entry => entry.bottles > 0)) {
    const rows = chosenRows(state, line, sample, known).filter(row => row.units > 0);
    if (!rows.length || rows.some(row => !(row.offer.price > 0))) { unpriced.push(line.key); continue; }
    for (const { offer, units } of rows) {
      const lineCost = productLineCost(offer, units);
      cost += lineCost;
      savings += units * offer.price - lineCost;
    }
  }
  return { cost, savings, unpriced };
}

/** The guest plan per category with every product pick ignored — the
 * quantities a budget fit or package tier starts from. */
export function plannedCategories(state: WizardState, sample: PlanningOffer[]): FitCategory[] {
  // The live state folds picked totals into `suggested`, so a picked category
  // falls back to the engine's own number; unpicked ones keep stepper overrides.
  const engine = new Map(livePlanLines({ ...state, productPicks: {}, productQuantities: {}, suggestionInputsKey: undefined }).map(line => [line.key, line]));
  return livePlanLines(state).map(line => picksFor(state, line.key).length ? engine.get(line.key) ?? line : line)
    .filter(line => line.bottles > 0).map(line => ({
    key: line.key, label: line.label,
    plannedMl: line.bottles * servingSize(line.key, state.sparklingService).unitMl,
    offers: sample.filter(offer => offer.key === line.key),
  }));
}

/** Replace EVERY pick with these lines' rows (a budget fit or a tier): stale
 * picks are zeroed so nothing from an older list can come back. No prices. */
export function linesPatch(state: WizardState, lines: Array<{ key: string; rows: PickRow[] }>) {
  const productQuantities: Record<string, number> = Object.fromEntries(Object.keys(state.productQuantities).map(id => [id, 0]));
  const productPicks = { ...state.productPicks };
  for (const line of lines) for (const { offer, units } of line.rows) {
    if (units <= 0) continue;
    productPicks[offer.id] = { key: line.key as FineCategoryId, name: offer.name.slice(0, 120), volumeMl: offer.volumeMl };
    productQuantities[offer.id] = Math.floor(units);
  }
  return { productQuantities, productPicks };
}

/** Several categories' rows at once (e.g. "Ways to save"): each entry is the
 * category's whole new list plus the bottles it drops. Identity + quantity
 * only — never prices. */
export function rowsPatch(state: WizardState, entries: Array<{ key: string; rows: PickRow[]; removed?: string[] }>) {
  let next: Pick<WizardState, 'productQuantities' | 'productPicks'> = { productQuantities: state.productQuantities, productPicks: state.productPicks };
  for (const entry of entries) next = patchFor({ ...state, ...next }, entry.key, entry.rows, entry.removed);
  return next;
}
