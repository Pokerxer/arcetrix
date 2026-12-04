import { byValue, perMl } from './occasionBudgetFit';
import type { PlanningOffer } from './occasionBudgetPlan';
import { groupMix, shiftMix, type MixGroup, type MixShares } from './occasionMix';
import { fineToGroup } from './occasionCategories';
import { servingSize } from './occasionQuantityPlan';
import { livePlanLines } from './wizardLivePlan';
import { planEstimate } from './wizardProductPicks';
import type { WizardState } from './wizardState';

/** Which bar group a selected category pours into (as the engine splits it). */
export function mixGroupOf(id: string, sparklingService: WizardState['sparklingService']): MixGroup | null {
  if (id === 'cocktails') return 'cocktails';
  const group = fineToGroup(id);
  if (group === 'toast') return sparklingService === 'bar' ? 'wine' : null;
  return group === 'wine' || group === 'beer' || group === 'spirits' ? group : null;
}

export function selectedMixGroups(state: WizardState): MixGroup[] {
  return [...new Set(state.categories.map(id => mixGroupOf(id, state.sparklingService)).filter((group): group is MixGroup => Boolean(group)))];
}

/** The split in force: the applied budget mix, else crowd pace × length. */
export function currentMix(state: WizardState): MixShares {
  return state.mixShares ?? groupMix(Number(state.hours) || 4, state.pace);
}

/** Sample price of ONE serving per group: the 3 best-value offers' average
 * volume price × the category's serving size, averaged over its categories. */
export function servingCosts(state: WizardState, sample: PlanningOffer[]): Partial<Record<MixGroup, number>> {
  const sums: Partial<Record<MixGroup, { total: number; count: number }>> = {};
  for (const id of state.categories) {
    const group = mixGroupOf(id, state.sparklingService);
    const offers = byValue(sample.filter(offer => offer.key === id)).slice(0, 3);
    if (!group || !offers.length) continue;
    const cost = offers.reduce((sum, offer) => sum + perMl(offer), 0) / offers.length * servingSize(id, state.sparklingService).servingMl;
    const entry = sums[group] ?? { total: 0, count: 0 };
    sums[group] = { total: entry.total + cost, count: entry.count + 1 };
  }
  return Object.fromEntries(Object.entries(sums).map(([group, entry]) => [group, entry!.total / entry!.count]));
}

/** A state with this mix applied — picks and stepper overrides belong to the
 * old split, so they drop out exactly as any planning-input change does. */
export function withMix(state: WizardState, mixShares: MixShares | undefined): WizardState {
  return { ...state, mixShares, productPicks: {}, productQuantities: {}, suggested: {}, suggestionInputsKey: undefined, productInputsKey: undefined };
}

/** "Balance mix to my budget": the SAME number of drinks, with share moved
 * from dearer groups to the cheapest-per-serving wine / beer / cans group — just enough to land
 * within `cap` (binary search on the shift), never more. Null when the plan
 * already fits, fewer than two groups are on the bar, or prices are missing.
 * `fits` false: even the strongest shift is over — the budget-fit tool on the
 * build step can then reduce quantities, openly. */
export function budgetMix(state: WizardState, sample: PlanningOffer[], cap?: number) {
  if (cap === undefined || !(cap > 0)) return null;
  const groups = selectedMixGroups(state);
  const costs = servingCosts(state, sample);
  const priced = groups.filter(group => costs[group] !== undefined);
  if (priced.length < 2 || priced.length < groups.length) return null;
  const cost = (mix: MixShares | undefined) => planEstimate(withMix(state, mix), livePlanLines(withMix(state, mix)), sample).cost;
  // Always from the AUTOMATIC mix: an applied mix is never shifted again.
  const base = groupMix(Number(state.hours) || 4, state.pace);
  const baseCost = cost(undefined);
  if (baseCost <= cap) return null;
  // Spirits can GIVE share but never receive it: a 45ml pour is often the
  // cheapest serving, yet turning a party into a spirits bar to save money is
  // not a plan we would give anyone. The target is the wine / beer / cans
  // group whose full shift saves the most on the REAL plan estimate (bottle
  // sizes, cases and the shown brands included — per-serving guesses mislead).
  const options = priced.filter(group => group !== 'spirits')
    .map(group => ({ group, full: cost(shiftMix(base, groups, group, 1)) }))
    .sort((a, b) => a.full - b.full);
  if (!options.length || options[0].full >= baseCost - 1) return null;
  const cheapest = options[0].group;
  const at = (t: number) => shiftMix(base, groups, cheapest, t);
  if (options[0].full > cap) return { shares: at(1), cheapest, baseCost, cost: options[0].full, fits: false };
  let low = 0, high = 1;
  for (let step = 0; step < 14; step += 1) {
    const mid = (low + high) / 2;
    if (cost(at(mid)) <= cap) high = mid; else low = mid;
  }
  return { shares: at(high), cheapest, baseCost, cost: cost(at(high)), fits: true };
}
