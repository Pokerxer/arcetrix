import { cocktailGuestsFor, staffNeed } from './wizardExtras';
import type { OccasionDraft } from './occasionDraft';
import { ALL_FINE_CATEGORY_IDS, FINE_CATEGORY_LABELS, toGroupPreferences, type FineCategoryId } from './occasionCategories';
import { WIZARD_PACE_LABELS, type WizardExtras, type WizardState } from './wizardState';
import type { BottleListItem } from './weddingBottleList';

/**
 * Keeps suggestion-derived bottle-list lines in step with the plan math: when
 * the guest/children/preference/pace steppers change, auto-added lines take
 * the fresh quantity and deselected drinks drop out. Manually entered lines
 * (catalogue picks, typed bottles) are never touched.
 */
export function syncSuggestedItems(items: BottleListItem[], fresh: Record<string, number>): BottleListItem[] {
  if (!items.some(item => item.fromSuggestions)) return items;
  const quantityByName = new Map(Object.entries(fresh).map(([key, quantity]) => [FINE_CATEGORY_LABELS[key as FineCategoryId] ?? key, quantity]));
  const next: BottleListItem[] = [];
  for (const item of items) {
    if (!item.fromSuggestions) { next.push(item); continue; }
    const quantity = quantityByName.get(item.name);
    if (quantity === undefined || quantity < 1) continue; // deselected or unsizable — auto line drops out
    next.push({ ...item, quantity: String(Math.min(9999, Math.max(1, Math.round(quantity)))) });
  }
  return next;
}

/** Add-on chips are discussion points for the team, never priced in the planner. */
export const WIZARD_EXTRAS_LABELS: Record<keyof WizardExtras, string> = {
  ice: 'Ice cubes', cooling: 'Cooling service', glassware: 'Glassware', packaging: 'Gift packaging', staff: 'Servers',
  cocktails: 'Cocktails & mocktails', decanters: 'Decanters & carafes', snacks: 'Snacks & treats', delivery: 'Delivery to your venue',
};

/** Composes the free-text brief: user notes first, then plan facts the user did not type. */
export function wizardNotes(state: WizardState): string {
  const lines: string[] = [];
  if (state.notes.trim()) lines.push(state.notes.trim());
  if (/^\d+$/.test(state.guests) && Number(state.guests) >= 1) {
    if (state.occasion === 'gifting') lines.push(`Recipients: ${Number(state.guests).toLocaleString('en-NG')}`);
    else {
      const children = /^\d+$/.test(state.children) ? Number(state.children) : 0;
      const adults = Math.max(0, Number(state.guests) - children);
      lines.push(`Guests: ${Number(state.guests).toLocaleString('en-NG')} (${adults.toLocaleString('en-NG')} adults${children > 0 ? `, ${children.toLocaleString('en-NG')} children` : ''})`);
      if (/^\d+$/.test(state.hours)) lines.push(`Event length: ${state.hours} hours (${WIZARD_PACE_LABELS[state.pace].toLowerCase()} pace)`);
      if (state.venue.trim()) lines.push(`Venue: ${state.venue.trim()}`);
      const menPct = Math.min(100, Math.max(0, Math.round(state.menPct)));
      lines.push(`Adult gender mix: ${menPct}% men / ${100 - menPct}% women`);
      lines.push(`Drink preference: about ${Math.min(100, Math.max(0, Math.round(state.alcoholPct)))}% of adults likely to drink alcohol`);
    }
  }
  if (state.categories.some(id => id === 'champagne' || id === 'sparkling-wine')) lines.push(`Sparkling/champagne: ${state.sparklingService === 'bar' ? 'throughout event, 150ml pours' : 'one shared toast per adult drinker, 90ml pours'}.`);
  if (state.categories.includes('energy-drinks')) lines.push(`Energy drinks: ${state.energyDrinkersPct ?? 0}% of adults interested; one assumed 250ml can each per event plus buffer.`);
  // Per-type adjustments from the types step — the team must know the plan
  // intentionally deviates from the standard allocation.
  const scaledTypes = Object.entries(state.typeScales ?? {}).filter(([, scale]) => typeof scale === 'number' && scale !== 1);
  if (scaledTypes.length) lines.push(`Type adjustments: ${scaledTypes.map(([type, scale]) => `${type} ×${scale}`).join(', ')} of the standard plan.`);
  const tiers = Object.entries(state.priceTiers ?? {}).filter(([, tier]) => tier === 'cheap' || tier === 'premium');
  if (tiers.length) lines.push(`Price positioning: ${tiers.map(([type, tier]) => `${type} ${tier === 'cheap' ? 'budget brands' : 'premium/top-shelf'}`).join(', ')}.`);
  if (state.budgetAmount) lines.push(`Beverage budget cap: NGN ${state.budgetAmount}; stock buffer ${state.bufferPct ?? 10}%.`);
  if (state.budgetRange) lines.push(`Budget range: ${state.budgetRange}`);
  const extras = (Object.keys(WIZARD_EXTRAS_LABELS) as (keyof WizardExtras)[]).filter(key => state.extras[key]).map(key => WIZARD_EXTRAS_LABELS[key]);
  // Servers travel with the customer's number (a count, never a price).
  const servers = state.extras.staff ? staffNeed(/^\d+$/.test(state.guests) ? Number(state.guests) : 0, Number(state.hours) || 0, state.servers).servers : 0;
  const cocktailGuests = state.extras.cocktails ? cocktailGuestsFor(state) : 0;
  if (extras.length) lines.push(`Add-ons to discuss: ${extras.map(label => label === WIZARD_EXTRAS_LABELS.staff && servers ? `${label} (${servers})` : label === WIZARD_EXTRAS_LABELS.cocktails && cocktailGuests ? `${label} (${cocktailGuests} guests)` : label).join(', ')}`);
  // Shop products picked on the add-on cards: names and quantities only, never prices.
  for (const key of ['glassware', 'decanters', 'snacks'] as const) {
    const picked = state.extras[key] ? state.extraProducts?.[key] ?? [] : [];
    if (picked.length) lines.push(`${WIZARD_EXTRAS_LABELS[key]}: ${picked.map(entry => `${entry.name}${entry.size ? ` (${entry.size})` : ''} × ${entry.quantity}`).join(', ')}`);
  }
  // The fine names only add information when the customer picked a non-default
  // set — an empty or full-catalog selection is already covered by the groups.
  if (state.categories.length && state.categories.join(',') !== ALL_FINE_CATEGORY_IDS.join(',')) {
    lines.push(`Selected categories: ${state.categories.map(id => FINE_CATEGORY_LABELS[id as FineCategoryId] ?? id).join(', ')}`);
  }
  if (state.preferredBrands.trim()) lines.push(`Preferred brands: ${state.preferredBrands.trim()}`);
  if (state.avoidBrands.trim()) lines.push(`Please avoid: ${state.avoidBrands.trim()}`);
  return lines.join('\n').slice(0, 500);
}

/** Reuses the existing occasion draft plumbing: ReviewStep writes this before the request form mounts. */
export function wizardDraftPatch(state: WizardState): OccasionDraft {  return {
    ...(state.occasion ? { occasion: state.occasion } : {}),
    fields: {
      channel: 'email',
      city: state.city,
      date: state.date,
      guests: state.occasion === 'gifting' ? '' : state.guests,
      budget: Number(state.budgetAmount) > 0 ? state.budgetAmount! : '',
      notes: wizardNotes(state),
    },
    ...(state.categories.length ? { preferences: toGroupPreferences(state.categories) } : {}),
    ...(state.items.length ? { items: state.items } : {}),
  };
}
