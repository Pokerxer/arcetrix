/**
 * Subpages use the planner math (4 Dec 2026). Later that day the occasion
 * pages and /events switched to rendering `OccasionWizard` itself and their
 * calculators were deleted; the wizard still uses `occasionGuestProfile` and
 * `wizardDeepLinkPatch` from here.
 *
 * /occasions/weddings, /corporate, /house-parties and /gifting used to run
 * their own share-per-row calculator (GuestDrinkCalculator + per-occasion
 * CalcConfig rows). This module is the ONE bridge from a subpage's inputs —
 * occasion, guests, hours, pace and the five drink checkboxes — to the
 * 7-step planner's own state, so every number comes from the same pure
 * functions the wizard calls: `livePlanLines` (→ `categoryPlan`), `iceNeed`,
 * `coolingNeed` and `staffNeed`. No prices anywhere; display only.
 *
 * Parity rule: `subpageWizardState(input)` equals what the wizard holds after
 * `wizardDeepLinkPatch(plannerSearch(input))`, so "Open in the planner" shows
 * the same numbers.
 */
import { BUDGET_RANGES, initialWizardState, WIZARD_PACE_LABELS, type WizardPace, type WizardState } from './wizardState';
import { occasionProfileFor, isExtendedOccasion, type OccasionId } from './occasionBrief';
import { FINE_CATEGORIES, WIZARD_TYPES, WIZARD_TYPE_IDS, type FineCategoryId, type WizardTypeId } from './occasionCategories';
import { livePlanLines } from './wizardLivePlan';
import { wizardConfigFor, type FineSuggestedLine } from './wizardQuantities';
import { servingSize } from './occasionQuantityPlan';
import { coolingNeed, iceNeed, staffNeed } from './wizardExtras';
import { budgetCap } from './occasionBudgetPlan';

/** The five drink checkboxes the subpages share (WeddingDrinkId). */
export type SubpageDrinkId = 'toast' | 'wine' | 'beer' | 'spirits' | 'alcohol-free';
export const SUBPAGE_DRINK_TYPE: Record<SubpageDrinkId, WizardTypeId> = {
  toast: 'sparkling', wine: 'wine', beer: 'beer', spirits: 'spirits', 'alcohol-free': 'non-alcoholic',
};

export const SUBPAGE_LIMITS = { minGuests: 1, maxGuests: 999, minHours: 1, maxHours: 12 } as const;

export type SubpagePlanInput = {
  occasion: string;
  guests: number;
  hours: number;
  pace?: WizardPace;
  /** Subpage checkbox ids; empty = every drink type (the wizard with all five types picked). */
  selection?: readonly string[];
};

const validGuests = (n: number) => Number.isSafeInteger(n) && n >= SUBPAGE_LIMITS.minGuests && n <= SUBPAGE_LIMITS.maxGuests;
const validHours = (n: number) => Number.isSafeInteger(n) && n >= SUBPAGE_LIMITS.minHours && n <= SUBPAGE_LIMITS.maxHours;
const isPace = (value: unknown): value is WizardPace => typeof value === 'string' && Object.hasOwn(WIZARD_PACE_LABELS, value);

/** Checkbox ids → wizard types, in the wizard's type order. Nothing checked = all types. */
export function subpageTypes(selection: readonly string[] = []): WizardTypeId[] {
  const chosen = new Set(selection.map(id => SUBPAGE_DRINK_TYPE[id as SubpageDrinkId] ?? (WIZARD_TYPE_IDS.includes(id as WizardTypeId) ? id : undefined)).filter(Boolean));
  return chosen.size ? WIZARD_TYPE_IDS.filter(id => chosen.has(id)) : [...WIZARD_TYPE_IDS];
}

/** Each chosen type preselects its usual drinks — exactly what the wizard's
 * types step does on a tap (TypesStep `toggle`). */
export function categoriesForTypes(types: readonly WizardTypeId[]): FineCategoryId[] {
  const ids = new Set<string>(WIZARD_TYPES.filter(type => types.includes(type.id)).flatMap(type => [...type.defaults]));
  return FINE_CATEGORIES.filter(category => ids.has(category.id)).map(category => category.id);
}

/** The occasion preset the wizard applies when an occasion is chosen
 * (OccasionWizard effect): children from the adults share, gender mix and
 * the adult drink preference. Gifting has recipients, not guests: no children. */
export function occasionGuestProfile(occasion: string, guests: number): { children: number; menPct: number; alcoholPct: number } {
  const profile = occasionProfileFor(occasion);
  const children = occasion === 'gifting' || !(guests > 0) ? 0 : Math.min(guests, Math.round((guests * (100 - profile.adultsPct)) / 100));
  return { children, menPct: profile.menPct, alcoholPct: profile.alcoholPct };
}

/** The planner state a subpage's inputs stand for. */
export function subpageWizardState(input: SubpagePlanInput): WizardState {
  const occasion = (isExtendedOccasion(input.occasion) ? input.occasion : '') as OccasionId | '';
  const guests = validGuests(input.guests) ? input.guests : 0;
  const hours = validHours(input.hours) ? input.hours : 0;
  const profile = occasionGuestProfile(occasion, guests);
  const types = subpageTypes(input.selection);
  return {
    ...initialWizardState,
    occasion,
    guests: guests ? String(guests) : '',
    hours: hours ? String(hours) : '',
    pace: isPace(input.pace) ? input.pace : initialWizardState.pace,
    children: String(profile.children),
    menPct: profile.menPct,
    alcoholPct: profile.alcoholPct,
    types,
    categories: categoriesForTypes(types),
  };
}

export type SubpagePlan = {
  state: WizardState;
  /** Planner lines with at least one unit, in catalogue order. */
  lines: FineSuggestedLine[];
  /** Assumed container per line (the planner's servingSize unit). */
  unitMl: Record<string, number>;
  guests: number; adults: number; children: number; alcoholPct: number; drinkers: number;
  ice: ReturnType<typeof iceNeed>;
  cooling: ReturnType<typeof coolingNeed>;
  staff: ReturnType<typeof staffNeed>;
  /** False for occasions with no guest plan (gifting, bulk) — same as the wizard. */
  hasGuestPlan: boolean;
};

/** Every number a subpage shows, from the planner's own functions. */
export function subpagePlan(input: SubpagePlanInput): SubpagePlan {
  const state = subpageWizardState(input);
  const guests = Number(state.guests) || 0;
  const children = Number(state.children) || 0;
  const adults = Math.max(0, guests - children);
  const hasGuestPlan = Boolean(wizardConfigFor(state.occasion));
  const lines = livePlanLines(state).filter(line => line.bottles > 0);
  const hours = Number(state.hours) || 0;
  return {
    state, lines,
    unitMl: Object.fromEntries(lines.map(line => [line.key, servingSize(line.key, state.sparklingService).unitMl])),
    guests, adults, children, alcoholPct: state.alcoholPct,
    drinkers: adults * state.alcoholPct / 100,
    ice: iceNeed(lines, hours, state.sparklingService),
    cooling: coolingNeed(lines, state.sparklingService),
    staff: staffNeed(guests, hours),
    hasGuestPlan,
  };
}

/** "75cl bottle", "33cl can", "1L carton" — the planner's assumed container. */
export function unitLabel(key: string, unitMl: number, count = 2): string {
  const size = unitMl >= 1000 ? `${unitMl / 1000}L` : unitMl % 10 === 0 ? `${unitMl / 10}cl` : `${unitMl}ml`;
  const noun = key === 'cocktails' || key === 'energy-drinks' ? 'can' : key === 'juice' || key === 'mixers' ? 'carton' : 'bottle';
  return `${size} ${noun}${count === 1 ? '' : 's'}`;
}

/** Stated budget band (the wizard's Event-step vocabulary) for a naira total. */
export function budgetRangeFor(total: number): string {
  if (!(Number.isFinite(total) && total > 0)) return '';
  return BUDGET_RANGES.find(range => (budgetCap(undefined, range) ?? Infinity) >= total) ?? BUDGET_RANGES[BUDGET_RANGES.length - 1];
}

/** Query string that opens the 7-step planner with the same inputs. Only
 * planning inputs travel — never prices, names or contact details. */
export function plannerSearch(input: SubpagePlanInput & { budgetRange?: string }): string {
  const params = new URLSearchParams({ occasion: input.occasion });
  if (validGuests(input.guests)) params.set('guests', String(input.guests));
  if (input.occasion !== 'gifting' && validHours(input.hours)) params.set('hours', String(input.hours));
  if (input.occasion !== 'gifting' && isPace(input.pace) && input.pace !== initialWizardState.pace) params.set('pace', input.pace);
  if (input.occasion !== 'gifting' && input.selection?.length) params.set('types', subpageTypes(input.selection).join(','));
  if (input.budgetRange && (BUDGET_RANGES as readonly string[]).includes(input.budgetRange)) params.set('budget', input.budgetRange);
  // Readable commas in the type list (URLSearchParams reads them back either way).
  return `?${params.toString().replace(/%2C/g, ',')}`;
}

export function plannerHref(input: SubpagePlanInput & { budgetRange?: string }): string {
  return `/occasions${plannerSearch(input)}#occasion-planner`;
}

/** The wizard side of the handoff: a validated patch from the URL. Only
 * `?occasion=` → just the occasion (the old deep link). With guests it also
 * applies the occasion preset and the types' usual drinks, and clears the
 * saved plan's per-type, mix and brand tweaks so the numbers equal the
 * subpage's. Unknown or out-of-range values are ignored. */
export function wizardDeepLinkPatch(search: string): Partial<WizardState> | null {
  const params = new URLSearchParams(search);
  const occasion = params.get('occasion') ?? '';
  if (!isExtendedOccasion(occasion)) return null;
  const patch: Partial<WizardState> = { occasion: occasion as OccasionId };
  const guests = Number(params.get('guests'));
  const budget = params.get('budget');
  if (budget && (BUDGET_RANGES as readonly string[]).includes(budget)) { patch.budgetRange = budget; patch.budgetAmount = undefined; }
  if (!validGuests(guests)) return patch;
  const hours = Number(params.get('hours'));
  const pace = params.get('pace');
  const typeParam = params.get('types');
  const state = subpageWizardState({
    occasion, guests,
    hours: validHours(hours) ? hours : Number(initialWizardState.hours),
    pace: isPace(pace) ? pace : undefined,
    selection: typeParam ? typeParam.split(',') : [],
  });
  return {
    ...patch,
    guests: state.guests, children: state.children, menPct: state.menPct, alcoholPct: state.alcoholPct,
    ...(occasion === 'gifting' ? {} : {
      hours: state.hours, pace: state.pace, types: state.types, categories: state.categories,
      typeScales: {}, mixShares: undefined, categoryWeights: undefined, bufferPct: undefined,
      energyDrinkersPct: undefined, sparklingService: undefined, buildMode: 'suggestions' as const,
      productPicks: {}, productQuantities: {}, productInputsKey: undefined, suggested: {}, suggestionInputsKey: undefined,
    }),
  };
}
