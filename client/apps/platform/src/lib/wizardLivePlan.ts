import { fineLines, wizardConfigFor, type FineSuggestedLine } from './wizardQuantities';
import { servingSize } from './occasionQuantityPlan';
import { typeOfFine, WIZARD_TYPES, WIZARD_TYPE_LABELS, type WizardTypeId } from './occasionCategories';
import type { WizardState } from './wizardState';
import { giftingLines } from './giftingPlan';

/** Overrides belong to this exact set of planning inputs, never a stale copy. */
export function planningInputKey(state: WizardState): string {
  return JSON.stringify([state.occasion, state.guests, state.children, state.hours, state.pace,
    state.alcoholPct, state.categories, state.bufferPct, state.energyDrinkersPct,
    state.sparklingService, state.categoryWeights, state.typeScales, state.mixShares ?? null,
    state.occasion === 'gifting' ? state.giftGroups ?? [] : null]);
}

/** Product picks from the build step's brand picker are valid only for the
 * planning inputs they were made under — same reset rule as every stepper. */
function productPicksActive(state: WizardState): boolean {
  return state.productInputsKey === planningInputKey(state) && Object.keys(state.productPicks).length > 0;
}

/** Summed units per picked category key: a category's product choices REPLACE
 * its generic allocation everywhere (lines, sidebar, items) so totals can
 * never drift apart. */
function pickedUnitsFor(state: WizardState, key: string): number | undefined {
  if (!productPicksActive(state)) return undefined;
  const entries = Object.entries(state.productQuantities)
    .filter(([id, quantity]) => state.productPicks[id]?.key === key && Number.isSafeInteger(quantity) && quantity > 0);
  if (!entries.length) return undefined;
  return entries.reduce((sum, [, quantity]) => sum + quantity, 0);
}

/** Picked products (with quantities) for one category, in state order. */
export function picksFor(state: WizardState, key: string): Array<{ id: string; pick: WizardState['productPicks'][string]; quantity: number }> {
  if (!productPicksActive(state)) return [];
  return Object.entries(state.productPicks)
    .filter(([, pick]) => pick.key === key)
    .map(([id, pick]) => ({ id, pick, quantity: state.productQuantities[id] ?? 0 }))
    .filter(entry => entry.quantity > 0);
}

/** Occasions the planner sizes: the guest-plan configs plus gifting (per recipient). */
export const plansQuantities = (occasion: string) => occasion === 'gifting' || Boolean(wizardConfigFor(occasion));

export function livePlanLines(state: WizardState): FineSuggestedLine[] {
  const config = wizardConfigFor(state.occasion);
  if (!state.categories.length) return [];
  if (!config && state.occasion !== 'gifting') return [];
  // Gifting is counted per recipient group, not poured per guest-hour.
  const lines = !config ? giftingLines(state.giftGroups ?? [], state.categories) : fineLines(config, state.categories, state.occasion, Number(state.guests), Number(state.hours),
    state.pace, Number(state.children), state.alcoholPct, state.menPct, {
      bufferPct: state.bufferPct, energyDrinkersPct: state.energyDrinkersPct,
      sparklingService: state.sparklingService, weights: state.categoryWeights, typeScales: state.typeScales, mixShares: state.mixShares,
    });
  const signatureMatch = state.suggestionInputsKey === planningInputKey(state);
  const picksActive = productPicksActive(state);
  // Picks must apply even when the fine-override signature is stale, so the
  // sidebar total and the request items can never drift apart.
  return lines.map(line => {
    // Product picks replace the generic allocation with the exact product count.
    const picked = picksActive ? pickedUnitsFor(state, line.key) : undefined;
    if (picked !== undefined) return { ...line, bottles: picked };
    if (!signatureMatch) return line;
    const override = state.suggested[line.key];
    const bottles = typeof override === 'number' && Number.isSafeInteger(override) && override >= 0
      && !(line.alcoholic && line.bottles === 0) ? override : line.bottles;
    return { ...line, bottles };
  });
}

/** Type-level view of the same live plan for the types step: the customer has
 * picked types but not refined categories yet, so the sidebar summarises the
 * automatic guest plan per TYPE (Wine ≈, Spirits ≈, …) instead of listing fine
 * categories. Same derivation, same totals — display only. */
export function liveTypeLines(state: WizardState): FineSuggestedLine[] {
  const fine = livePlanLines(state);
  return WIZARD_TYPES.map(type => {
    const members = fine.filter(line => typeOfFine(line.key) === type.id && line.bottles > 0);
    const bottles = members.reduce((sum, line) => sum + line.bottles, 0);
    return {
      key: type.id as WizardTypeId,
      label: WIZARD_TYPE_LABELS[type.id],
      bottles,
      alcoholic: type.id !== 'non-alcoholic',
      step: 1,
      math: bottles
        ? `${type.label} — combined ${members.length} drink${members.length === 1 ? '' : 's'} from this type; refine the exact drinks on the categories step.`
        : `${type.label} — not selected.`,
    };
  }).filter(line => line.bottles > 0);
}

/** One derivation supplies sidebar, review, saved draft and staff request. */
export function liveWizardState(state: WizardState): WizardState {
  if (state.buildMode !== 'suggestions' || !plansQuantities(state.occasion)) return state;
  const lines = livePlanLines(state);
  const picksActive = productPicksActive(state);
  return { ...state,
    suggestionInputsKey: planningInputKey(state),
    suggested: Object.fromEntries(lines.map(line => [line.key, line.bottles])),
    items: lines.filter(line => line.bottles > 0).flatMap(line => {
      // Picked products travel as their own request rows (name + size +
      // quantity — no prices), replacing the generic category row.
      const picked = picksFor(state, line.key);
      if (picksActive && picked.length) {
        return picked.map(({ id, pick, quantity }) => ({
          id: `auto-product-${id}`, name: pick.name,
          size: `${pick.volumeMl}ml`, unit: 'bottles' as const,
          quantity: String(quantity), fromSuggestions: true,
        }));
      }
      return [{
        id: `auto-${line.key}`, name: line.label,
        size: `${servingSize(line.key, state.sparklingService).unitMl}ml (assumed)`,
        unit: 'bottles' as const, quantity: String(line.bottles), fromSuggestions: true,
      }];
    }),
  };
}
