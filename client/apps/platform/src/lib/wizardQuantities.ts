import { categoryPlan, type PlanningOptions } from './occasionQuantityPlan';
import { weddingToastCalc } from '@/components/Weddings/planning';
import { corporateEventCalc } from '@/components/Occasions/corporate/calcConfig';
import { housePartyCalcConfig } from '@/components/Occasions/house-parties/config';
import { familyCelebrationCalc } from '@/components/Occasions/family/config';
import { categoryMappingFor, OCCASION_DRINK_LABELS, occasionBase, rowsForSelection, uncoveredSelection, type OccasionDrinkId } from './occasions/categoryRows';
import { FINE_CATEGORIES, fineToGroup, type FineCategoryId } from './occasionCategories';
import type { CalcConfig, CalcRow } from './occasions/types';
import type { OccasionId } from './occasionBrief';
import { PACE_MULTIPLIERS, WIZARD_PACE_LABELS, type WizardPace } from './wizardState';

/**
 * Base occasion calculator configs. Every extended celebration (traditional
 * wedding, engagement, birthday, …) is served by its base occasion's config
 * through the aliasing in occasionBase. Gifting and bulk have none: gifting
 * is planned per recipient (its own toolkit owns that), and bulk buyers enter
 * the bottles they already know. Never invent a config to fill the gap — the
 * build step says so honestly instead.
 */
export const WIZARD_CALCS: Record<string, CalcConfig> = {
  weddings: weddingToastCalc,
  corporate: corporateEventCalc,
  'house-parties': housePartyCalcConfig,
  family: familyCelebrationCalc,
};

export function wizardConfigFor(occasion: string): CalcConfig | null {
  const base = occasionBase(occasion);
  return (base && WIZARD_CALCS[base]) || null;
}

export type SuggestedLine = { row: CalcRow; bottles: number; math: string };

/**
 * Deterministic serving math with a transparent pace multiplier. At "mixed" pace,
 * no children and full preference the numbers match GuestDrinkCalculator exactly.
 * Alcoholic rows are planned against the drinker pool — adults scaled by the
 * stated drink preference; children count towards the non-alcoholic rows (they
 * drink, just not alcohol).
 */
export function computeSuggestions(config: CalcConfig, guests: number, hours: number, pace: WizardPace, children = 0, alcoholPct = 100, menPct = 50): SuggestedLine[] {
  if (!Number.isSafeInteger(guests) || guests < 1 || !Number.isSafeInteger(hours) || hours < 1) return [];
  const adults = Math.max(0, guests - Math.max(0, Math.min(children, guests)));
  const multiplier = PACE_MULTIPLIERS[pace];
  const preference = Math.min(100, Math.max(0, Math.round(alcoholPct)));
  return config.rows.map(row => {
    const share = Math.min(100, Math.max(0, Number.isFinite(row.sharePercent) ? row.sharePercent : 0));
    const drinkers = row.alcoholic ? adults * (preference / 100) : guests;
    const served = Math.round((drinkers * share) / 100);
    const rate = (row.drinksPerGuest + Math.max(0, hours - 1) * (row.drinksPerExtraHour ?? 1)) * multiplier;
    const drinks = Math.round(served * rate);
    let bottles = drinks > 0 ? Math.ceil(drinks / row.servingsPerBottle) : 0;
    if (row.roundTo && row.roundTo > 1 && bottles > 0) bottles = Math.ceil(bottles / row.roundTo) * row.roundTo;
    const paceNote = pace === 'mixed' ? '' : ` · ${WIZARD_PACE_LABELS[pace].toLowerCase()} pace`;
    let baseNote: string;
    if (row.alcoholic && preference < 100) baseNote = `${preference}% of ${adults.toLocaleString('en-NG')} adults (≈ ${Math.round(drinkers).toLocaleString('en-NG')} drinkers)`;
    else if (row.alcoholic && children > 0) baseNote = `${adults.toLocaleString('en-NG')} adults`;
    else baseNote = `${drinkers.toLocaleString('en-NG')} guests`;
    const math = `${baseNote} · ${Math.round(share)}% with ${row.category.toLowerCase()} · ${drinks.toLocaleString('en-NG')} servings ÷ ${row.servingsPerBottle} per bottle${paceNote}`;
    return { row, bottles, math };
  });
}

/** "Let our team decide" applies the same drinks catalog on every occasion, except opt-in energy drinks —
 * the whole non-alcoholic set included. Deterministic, never AI. */
export function defaultCategoriesFor(_occasion: OccasionId | ''): FineCategoryId[] {
  return FINE_CATEGORIES.filter(category => category.id !== 'energy-drinks').map(category => category.id);
}

/** Fine categories whose generic group is backed by a popular config row, catalog order within groups — the "top categories" shown first. */
export function topCategoryIds(occasion: OccasionId | ''): FineCategoryId[] {
  const config = wizardConfigFor(occasion);
  if (!config) return [];
  const mapping = categoryMappingFor(occasion);
  const topGroups = (Object.keys(OCCASION_DRINK_LABELS) as OccasionDrinkId[])
    .filter(group => (mapping[group] ?? []).some(rowId => config.rows.some(row => row.id === rowId && row.popular)));
  return FINE_CATEGORIES.filter(category => category.id !== 'energy-drinks' && topGroups.includes(category.group)).map(category => category.id);
}

/** Selected categories → their mapped rows for this occasion, plus the honest uncovered ids.
 * Accepts both vocabularies: fine wizard ids (red wine, gin, …) and the five legacy generic ids. */
export function rowsAndUncovered(config: CalcConfig, selection: string[], occasion: string): { rows: CalcRow[]; uncovered: OccasionDrinkId[] } {
  const groups = [...new Set(selection.map(fineToGroup))];
  const mapping = categoryMappingFor(occasion);
  return { rows: rowsForSelection(config, groups, mapping).rows, uncovered: uncoveredSelection(groups, mapping) };
}

export function totalFromLines(lines: SuggestedLine[]): number {
  return lines.reduce((sum, line) => sum + line.bottles, 0);
}

export type FineSuggestedLine = {
  /** Fine category id after selection; group row id in the pre-selection preview. */
  key: string;
  label: string;
  bottles: number;
  math: string;
  alcoholic: boolean;
  step: number;
};

/** Group-level preview before any selection: every mapped row, keyed by row id. */
export function previewLines(config: CalcConfig, guests: number, hours: number, pace: WizardPace, children = 0, alcoholPct = 100, menPct = 50, options: PlanningOptions = {}): FineSuggestedLine[] {
  return fineLines(config, defaultCategoriesFor(''), '', guests, hours, pace, children, alcoholPct, menPct, options);
}

/** Fine categories share serving pools; unit rounding happens after allocation. */
export function fineLines(_config: CalcConfig, selection: string[], _occasion: string, guests: number, hours: number, pace: WizardPace, children = 0, alcoholPct = 100, _menPct = 50, options: PlanningOptions = {}): FineSuggestedLine[] {
  return categoryPlan({ guests, children, hours, pace, alcoholPct, categories: selection, ...options })
    .map(line => ({ key: line.key, label: line.label, bottles: line.units, math: line.math, alcoholic: line.alcoholic, step: 1 }));
}
