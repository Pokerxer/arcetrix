import type { DrinkCategoryPreference } from './occasionGeneration';

/**
 * Fine-grained drink categories the wizard shows as selection cards
 * (red wine, white wine, champagne, gin, vodka, tequila, …). Each fine
 * category maps to one of the five generic planning groups whose
 * deterministic quantity math is already proven; the fine names travel to
 * the team in the brief notes and the generic group ids keep the request
 * payload and the staff-side generation contract intact.
 */
export const FINE_CATEGORIES = [
  { id: 'champagne', label: 'Champagne', group: 'toast', planWeight: 1.3 },
  { id: 'sparkling-wine', label: 'Sparkling wine', group: 'toast', planWeight: 0.7 },
  { id: 'red-wine', label: 'Red wine', group: 'wine', planWeight: 1.2 },
  { id: 'rose-wine', label: 'Rosé wine', group: 'wine', planWeight: 0.6 },
  { id: 'white-wine', label: 'White wine', group: 'wine', planWeight: 0.8 },
  { id: 'fortified-wine', label: 'Fortified & dessert wine', group: 'wine', planWeight: 0.3 },
  { id: 'beer', label: 'Beer & lager', group: 'beer', planWeight: 1 },
  { id: 'cider', label: 'Cider', group: 'beer', planWeight: 0.5 },
  { id: 'gin', label: 'Gin', group: 'spirits', planWeight: 1.2 },
  { id: 'vodka', label: 'Vodka', group: 'spirits', planWeight: 1.1 },
  { id: 'tequila', label: 'Tequila & mezcal', group: 'spirits', planWeight: 0.5 },
  { id: 'whisky', label: 'Whisky (Scotch & bourbon)', group: 'spirits', planWeight: 1.2 },
  { id: 'brandy', label: 'Brandy & cognac', group: 'spirits', planWeight: 1 },
  { id: 'rum', label: 'Rum', group: 'spirits', planWeight: 0.5 },
  { id: 'liqueurs', label: 'Liqueurs, aperitifs & digestifs', group: 'spirits', planWeight: 0.3 },
  { id: 'sake-soju', label: 'Sake & soju', group: 'spirits', planWeight: 0.3 },
  { id: 'cocktails', label: 'Ready-to-drink cocktails', group: 'spirits', planWeight: 0.7 },
  { id: 'soft-drinks', label: 'Soft drinks', group: 'alcohol-free', planWeight: 0.6 },
  { id: 'water', label: 'Water', group: 'alcohol-free', planWeight: 2 },
  { id: 'juice', label: 'Juice', group: 'alcohol-free', planWeight: 0.3 },
  { id: 'yogurt-drinks', label: 'Yogurt & milk drinks', group: 'alcohol-free', planWeight: 0.3 },
  { id: 'malt-drinks', label: 'Malt drinks', group: 'alcohol-free', planWeight: 0.3 },
  { id: 'palm-wine', label: 'Palm wine & traditional', group: 'alcohol-free', planWeight: 0.3 },
  { id: 'coffee-tea', label: 'Coffee & tea', group: 'alcohol-free', planWeight: 0.15 },
  { id: 'bitters', label: 'Bitters', group: 'alcohol-free', planWeight: 0.2 },
  { id: 'energy-drinks', label: 'Energy drinks', group: 'alcohol-free', planWeight: 0.15 },
  { id: 'mixers', label: 'Mixers', group: 'alcohol-free', planWeight: 0.2 },
  { id: 'syrups', label: 'Syrups', group: 'alcohol-free', planWeight: 0.05 },
] as const;

export type FineCategoryId = typeof FINE_CATEGORIES[number]['id'];
const FINE_IDS: FineCategoryId[] = FINE_CATEGORIES.map(category => category.id);

/** The full catalog — the wizard's standing selection on every occasion. */
export const ALL_FINE_CATEGORY_IDS: FineCategoryId[] = [...FINE_IDS];

export const FINE_CATEGORY_LABELS: Record<FineCategoryId, string> = Object.fromEntries(
  FINE_CATEGORIES.map(category => [category.id, category.label]),
) as Record<FineCategoryId, string>;

const GROUP_BY_FINE: Record<FineCategoryId, DrinkCategoryPreference> = Object.fromEntries(
  FINE_CATEGORIES.map(category => [category.id, category.group]),
) as Record<FineCategoryId, DrinkCategoryPreference>;

/** Typical consumption weight per drink — the group plan is distributed by
 * these weights (drinks.ng's per-guest coefficients, normalized per group)
 * instead of an even split, so water ≫ juice ≫ syrups. */
export const PLAN_WEIGHTS: Record<FineCategoryId, number> = Object.fromEntries(
  FINE_CATEGORIES.map(category => [category.id, category.planWeight]),
) as Record<FineCategoryId, number>;

export function finePlanWeight(id: string): number {
  return PLAN_WEIGHTS[id as FineCategoryId] ?? 1;
}

/** Accepts both vocabularies: legacy drafts carry generic ids, new plans carry fine ids. */
export function isFineCategory(id: string): id is FineCategoryId {
  return FINE_IDS.includes(id as FineCategoryId);
}

export function fineToGroup(id: string): DrinkCategoryPreference {
  if (isFineCategory(id)) return GROUP_BY_FINE[id];
  // Legacy generic id — used verbatim when it is one of the five groups.
  return (['toast', 'wine', 'beer', 'spirits', 'alcohol-free'].includes(id))
    ? (id as DrinkCategoryPreference)
    : 'alcohol-free';
}

/** Unique generic groups behind a selection — the payload/staff-side vocabulary. */
export function toGroupPreferences(ids: string[]): DrinkCategoryPreference[] {
  return [...new Set(ids.map(fineToGroup))];
}

/** Legacy drafts: map the five generic ids to their representative fine category. */
const LEGACY_REPRESENTATIVE: Record<DrinkCategoryPreference, FineCategoryId> = {
  toast: 'champagne', wine: 'red-wine', beer: 'beer', spirits: 'gin', 'alcohol-free': 'soft-drinks',
};

/** Sanitised wizard selection: fine ids kept, legacy generic ids upgraded. */
export function sanitizeFineCategories(value: unknown): FineCategoryId[] {
  if (!Array.isArray(value)) return [];
  const mapped = value
    .filter((id): id is string => typeof id === 'string')
    .map(id => (isFineCategory(id) ? id : LEGACY_REPRESENTATIVE[fineToGroup(id)] ?? 'soft-drinks'))
    .filter((id, index, all) => all.indexOf(id) === index);
  return mapped.slice(0, 40);
}

/** Wizard drink TYPES — the pool groups the quantity engine already uses.
 * The customer picks types first; the Categories step then shows only the
 * fine categories inside the chosen types. `defaults` are preselected when a
 * type is chosen; water stays always included through the engine either way. */
export const WIZARD_TYPES = [
  { id: 'wine', label: 'Wine', blurb: 'Red, white, rosé, port & dessert', fineIds: ['red-wine', 'rose-wine', 'white-wine', 'fortified-wine'], defaults: ['red-wine', 'white-wine'] },
  { id: 'beer', label: 'Beer & cider', blurb: 'Lager, stout and cider', fineIds: ['beer', 'cider'], defaults: ['beer'] },
  { id: 'spirits', label: 'Spirits', blurb: 'Whisky, gin, vodka, brandy, ready-to-drink cans and more', fineIds: ['gin', 'vodka', 'tequila', 'whisky', 'brandy', 'rum', 'liqueurs', 'sake-soju', 'cocktails'], defaults: ['gin', 'whisky', 'brandy'] },
  { id: 'sparkling', label: 'Champagne & sparkling', blurb: 'One shared toast or throughout the event', fineIds: ['champagne', 'sparkling-wine'], defaults: ['champagne', 'sparkling-wine'] },
  { id: 'non-alcoholic', label: 'Non-alcoholic', blurb: 'Water, soft drinks, juice, malt, palm wine and more', fineIds: ['soft-drinks', 'water', 'juice', 'yogurt-drinks', 'malt-drinks', 'palm-wine', 'coffee-tea', 'bitters', 'energy-drinks', 'mixers', 'syrups'], defaults: ['water', 'soft-drinks', 'juice'] },
] as const;

export type WizardTypeId = typeof WIZARD_TYPES[number]['id'];
export const WIZARD_TYPE_IDS: WizardTypeId[] = WIZARD_TYPES.map(type => type.id);
export const WIZARD_TYPE_LABELS: Record<WizardTypeId, string> = Object.fromEntries(
  WIZARD_TYPES.map(type => [type.id, type.label]),
) as Record<WizardTypeId, string>;

/** The type a fine category belongs to; unknown ids land in Non-alcoholic. */
export function typeOfFine(id: string): WizardTypeId {
  const type = WIZARD_TYPES.find(entry => (entry.fineIds as readonly string[]).includes(id));
  return (type?.id ?? 'non-alcoholic') as WizardTypeId;
}

/** Types present in a category selection, in catalog order — used to derive
 * types from old saved plans and from "Let our team decide". */
export function typesOfFine(ids: readonly string[]): WizardTypeId[] {
  const present = WIZARD_TYPES.filter(type => ids.some(id => (type.fineIds as readonly string[]).includes(id)));
  return present.map(type => type.id);
}
