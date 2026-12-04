import { FINE_CATEGORIES, finePlanWeight, fineToGroup, typeOfFine, WIZARD_TYPE_LABELS } from './occasionCategories';
import type { WizardPace } from './wizardState';
import { groupMix, type MixShares } from './occasionMix';

export const PLANNING_RATES = {
  /** Researched caterer baseline (Total Wine wedding planning guide): two
   * drinks in the first hour, one per hour after, half-rate after hour six
   * for marathon events. Multiplied by pace. House assumption, not intake advice. */
  firstHourDrinks: 2, hourlyDrinks: 1, lateHourDrinks: 0.5, lateHourStart: 6,
  adultRefreshmentMlPerHour: 250, drinkerRefreshmentMlPerHour: 125, childRefreshmentMlPerHour: 200,
  waterMlPerHour: 250, bufferPct: 10, energyCansPerAdultPerEvent: 1, toastPourMl: 90,
  pace: { relaxed: 0.75, mixed: 1, lively: 1.25 },
};
export type PlanningOptions = { sparklingService?: 'toast' | 'bar'; energyDrinkersPct?: number; bufferPct?: number; weights?: Record<string, number>; typeScales?: Record<string, number>; mixShares?: MixShares };
export type QuantityInput = PlanningOptions & {
  guests: number; children: number; hours: number; alcoholPct: number;
  pace: WizardPace; categories: readonly string[];
};
export type CategoryQuantity = {
  key: string; label: string; alcoholic: boolean; servings: number;
  servingMl: number; unitMl: number; units: number; math: string;
};
/** Non-alcoholic, caffeine-free drinks children are planned for. */
const CHILD_SAFE = new Set(['soft-drinks', 'juice', 'malt-drinks', 'yogurt-drinks']);
const bounded = (n: number, min: number, max: number, fallback = min) => Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;

/** Duration curve: two drinks the first hour, one per hour after, half-rate
 * after hour six for marathon events, times the pace multiplier. One-hour
 * events plan less than four-hour events; nothing is fixed or unbounded. */
export function alcoholServingsPerDrinker(hours: number, pace: WizardPace = 'mixed'): number {
  const h = bounded(hours, 1, 12, 4);
  const paced = PLANNING_RATES.pace[pace] ?? 1;
  return (PLANNING_RATES.firstHourDrinks
    + (Math.min(h, PLANNING_RATES.lateHourStart) - 1) * PLANNING_RATES.hourlyDrinks
    + Math.max(0, h - PLANNING_RATES.lateHourStart) * PLANNING_RATES.lateHourDrinks) * paced;
}

export function servingSize(key: string, sparklingService: 'toast' | 'bar' = 'toast'): { servingMl: number; unitMl: number } {
  const group = fineToGroup(key);
  if (group === 'toast' && sparklingService !== 'bar') return { servingMl: PLANNING_RATES.toastPourMl, unitMl: 750 };
  // Catalog-accurate containers for the newer categories (checked before the
  // group fallbacks so they always win).
  if (key === 'fortified-wine') return { servingMl: 60, unitMl: 750 }; // port & sherry pour small
  if (key === 'cider') return { servingMl: 355, unitMl: 500 };
  if (key === 'yogurt-drinks') return { servingMl: 250, unitMl: 500 }; // Hollandia-style packs
  if (key === 'coffee-tea') return { servingMl: 200, unitMl: 1000 }; // flasks
  if (key === 'palm-wine') return { servingMl: 250, unitMl: 1000 }; // sold by the litre
  if (key === 'bitters') return { servingMl: 50, unitMl: 200 }; // Alomo-style shots
  // Ready-to-drink cocktails come as single-serve cans — one can is one drink,
  // nothing like a 750ml bottle of concentrated spirits.
  if (key === 'cocktails') return { servingMl: 250, unitMl: 250 };
  if (group === 'wine' || group === 'toast') return { servingMl: 150, unitMl: 750 };
  if (group === 'spirits') return { servingMl: 45, unitMl: 750 };
  // A beer is drunk by the bottle: one serving = one 330ml bottle/can. (The
  // US 355ml "standard drink" inflated every beer list by ~7.6% on top of the
  // buffer.)
  if (group === 'beer') return { servingMl: 330, unitMl: 330 };
  if (key === 'energy-drinks') return { servingMl: 250, unitMl: 250 };
  if (key === 'water') return { servingMl: 250, unitMl: 500 };
  if (key === 'syrups') return { servingMl: 20, unitMl: 750 };
  return { servingMl: 250, unitMl: key === 'juice' || key === 'mixers' ? 1000 : 330 };
}

/** Allocate servings, never bottle counts. Gender is deliberately not an input.
 * Rates and buffer are stock-planning assumptions, not intake recommendations. */
export function categoryPlan(input: QuantityInput): CategoryQuantity[] {
  if (!Number.isSafeInteger(input.guests) || input.guests < 1 || input.guests > 999 ||
      !Number.isFinite(input.children) || !Number.isFinite(input.hours) || input.hours <= 0 || input.hours > 12) return [];
  const children = Math.floor(bounded(input.children, 0, input.guests));
  const adults = input.guests - children;
  // The adult alcohol-drinker percentage applies to adults only — children never
  // enter the alcohol pool. Male/female counts stay descriptive metadata.
  const drinkers = adults * bounded(input.alcoholPct, 0, 100) / 100;
  const buffer = 1 + bounded(input.bufferPct ?? PLANNING_RATES.bufferPct, 0, 30) / 100;
  const selected = FINE_CATEGORIES.filter(x => input.categories.includes(x.id));
  // Water is always supplied, even when only alcoholic categories were selected.
  if (!selected.some(x => x.id === 'water')) selected.push(FINE_CATEGORIES.find(x => x.id === 'water')!);
  const toast = selected.filter(x => x.group === 'toast' && input.sparklingService !== 'bar');
  const alcohol = selected.filter(x => x.group !== 'alcohol-free' && !toast.includes(x));
  const refreshment = selected.filter(x => x.group === 'alcohol-free' && !['water', 'mixers', 'syrups', 'energy-drinks'].includes(x.id));
  // Total alcohol demand is ONE shared pool for every selected alcoholic
  // category: the duration curve × adult drinkers. Adding categories
  // redistributes the pool; it never multiplies it. Whisky has no separate
  // cap — selected alone it simply carries the whole pool.
  const alcoholServings = drinkers * alcoholServingsPerDrinker(input.hours, input.pace);
  // Explicit toast choice: one shared toast pour per adult drinker, deducted
  // from the pool so sparkling never duplicates bar demand.
  const toastServings = toast.length ? drinkers : 0;
  const barServings = Math.max(0, alcoholServings - toastServings);
  const effectiveDrinkers = alcohol.length || toastServings > 0 ? drinkers : 0;
  // Bar weights: the researched split (wine 50 / beer 30 / spirits 20 /
  // ready-to-drink cans 10) shaped by crowd pace and event length
  // (`groupMix`), or the customer's applied budget mix — normalised across
  // the selected categories. The pool size never changes, only its split.
  // Spirits peers (gin, vodka, whisky, …) split the spirits share evenly, so
  // whisky alone takes all of it and whisky+vodka halve it. Ready-to-drink
  // cans never share the straight-spirits weight: a 250ml can is one drink,
  // not a 750ml bottle of concentrated spirit.
  const barGroups: Record<string, number> = { ...(input.mixShares ?? groupMix(input.hours, input.pace)) };
  const weight = (id: string, fallback: number) => bounded(input.weights?.[id] ?? fallback, 0, 100);
  // Within a group the members divide the group's share by their typical
  // consumption weights (drinks.ng per-guest coefficients): red wine leans
  // over white, gin/whisky over tequila/rum, water ≫ juice among refreshments.
  const groupDefault = (id: string) => {
    // In throughout-event mode sparkling joins the bar and shares the wine share.
    const rawGroup = fineToGroup(id);
    const group = rawGroup === 'toast' ? 'wine' : rawGroup;
    const peers = alcohol.filter(x => fineToGroup(x.id) === rawGroup && x.id !== 'cocktails');
    const peerWeightSum = peers.reduce((s, peer) => s + finePlanWeight(peer.id), 0);
    return (barGroups[group] ?? 0) * finePlanWeight(id) / Math.max(1e-9, peerWeightSum);
  };
  const alcoholWeight = (id: string) => weight(id, id === 'cocktails' ? barGroups.cocktails : groupDefault(id));
  const sumAlcohol = alcohol.reduce((s, x) => s + alcoholWeight(x.id), 0);
  const sumToast = toast.reduce((s, x) => s + finePlanWeight(x.id), 0);
  const sumRefreshment = refreshment.reduce((s, x) => s + weight(x.id, finePlanWeight(x.id)), 0);
  const sumChildSafe = refreshment.filter(x => CHILD_SAFE.has(x.id)).reduce((s, x) => s + weight(x.id, finePlanWeight(x.id)), 0);
  const spiritWeight = alcohol.filter(x => fineToGroup(x.id) === 'spirits' && x.id !== 'cocktails').reduce((s, x) => s + alcoholWeight(x.id), 0);
  // Per-type adjustments from the types step (×0.5–×10): the type's member
  // drinks scale proportionally inside the shared pool. Energy drinks are
  // excluded (their own explicit per-event control); mixers pour with
  // spirits, so they inherit the Spirits scale.
  const scales = input.typeScales ?? {};
  const scaleFor = (id: string) => {
    if (id === 'energy-drinks') return 1;
    if (id === 'mixers') return bounded(scales.spirits ?? 1, 0.5, 10, 1);
    return bounded(scales[typeOfFine(id)] ?? 1, 0.5, 10, 1);
  };
  return selected.map(category => {
    const { servingMl, unitMl } = servingSize(category.id, input.sparklingService);
    const alcoholic = category.group !== 'alcohol-free';
    let servings = 0;
    if (toast.includes(category)) servings = sumToast ? toastServings * weight(category.id, finePlanWeight(category.id)) / sumToast : 0;
    else if (alcoholic) servings = sumAlcohol ? barServings * alcoholWeight(category.id) / sumAlcohol : 0;
    else if (category.id === 'energy-drinks') servings = adults * bounded(input.energyDrinkersPct ?? 0, 0, 100) / 100 * PLANNING_RATES.energyCansPerAdultPerEvent;
    else if (category.id === 'water') servings = input.guests * input.hours * PLANNING_RATES.waterMlPerHour / servingMl;
    else if (category.id === 'mixers') servings = spiritWeight && sumAlcohol ? barServings * spiritWeight / sumAlcohol * 150 / servingMl : 0;
    // Syrup requires a recipe (staff-quantified). Bitters, palm wine and
    // coffee/tea stay inside the adults-only refreshment volume; children get
    // their own (smaller) volume split across the kid-safe drinks only — soft
    // drinks, juice, malt, yoghurt — never bitters, palm wine or caffeine.
    else if (category.id !== 'syrups') {
      const volume = ((adults - effectiveDrinkers) * PLANNING_RATES.adultRefreshmentMlPerHour + effectiveDrinkers * PLANNING_RATES.drinkerRefreshmentMlPerHour) * input.hours;
      servings = sumRefreshment ? volume / servingMl * weight(category.id, finePlanWeight(category.id)) / sumRefreshment : 0;
      if (CHILD_SAFE.has(category.id) && sumChildSafe) {
        servings += children * PLANNING_RATES.childRefreshmentMlPerHour * input.hours / servingMl * weight(category.id, finePlanWeight(category.id)) / sumChildSafe;
      }
    }
    servings = Number((servings * scaleFor(category.id) * buffer).toFixed(10));
    const units = servings > 0 ? Math.ceil(Number((servings * servingMl / unitMl).toFixed(10))) : 0;
    const scale = scaleFor(category.id);
    const scaleNote = scale !== 1 ? ` Adjusted ×${scale} for your ${WIZARD_TYPE_LABELS[typeOfFine(category.id)].toLowerCase()} preference.` : '';
    const serviceNote = toast.includes(category) ? ' One shared toast per adult drinker, split across selected sparkling categories; no hourly multiplier.' : '';
    const energyNote = category.id === 'energy-drinks' ? ' Adult opt-in only; one assumed can per participating adult per event, not per hour.' : '';
    return { key: category.id, label: category.label, alcoholic, servings, servingMl, unitMl, units,
      math: `${servings.toFixed(1)} × ${servingMl}ml servings; ${bounded(input.bufferPct ?? 10, 0, 30)}% buffer included → ${units} assumed ${unitMl}ml units. ${alcoholic ? `${drinkers.toFixed(1)} adult drinkers; one shared alcohol pool of ${alcoholServings.toFixed(1)} servings.` : category.id === 'water' ? 'Water for every guest, children included.' : CHILD_SAFE.has(category.id) ? 'Non-drinking adults, drinkers between rounds, and children.' : 'Adult refreshments / recipe mixers only.'}${energyNote}${serviceNote}${scaleNote}` };
  });
}
