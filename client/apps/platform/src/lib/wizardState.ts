import { sanitizeGiftGroups, type GiftGroup, type GiftMode } from './giftingPlan';
import { sanitizeMix, type MixShares } from './occasionMix';
import { OCCASION_LABELS, prepareOccasionBrief, type OccasionId } from './occasionBrief';
import { isFineCategory, sanitizeFineCategories, typesOfFine, WIZARD_TYPE_IDS, type FineCategoryId, type WizardTypeId } from './occasionCategories';import { validateBottleList, type BottleListItem } from './weddingBottleList';

export const WIZARD_PACE_LABELS = { relaxed: 'Relaxed', mixed: 'Mixed', lively: 'Lively' } as const;
export type WizardPace = keyof typeof WIZARD_PACE_LABELS;
/** Transparent pace multipliers applied to the per-hour serving rate. */
export const PACE_MULTIPLIERS: Record<WizardPace, number> = { relaxed: 0.75, mixed: 1, lively: 1.25 };
export const BUILD_MODES = { suggestions: 'suggestions', own: 'own' } as const;
export type BuildMode = typeof BUILD_MODES[keyof typeof BUILD_MODES];
/** Per-type price positioning for the catalogue sample: which shelf the
 * estimate prices (cheap → price_low, premium → price_high, standard →
 * relevance). A preference, not a quantity input — it never resets steppers. */
export const PRICE_TIERS = ['cheap', 'standard', 'premium'] as const;
export type PriceTier = typeof PRICE_TIERS[number];
/** A catalogue product the customer chose on the build step: the REQUEST only
 * ever carries name/size/quantity — `each` (the per-bottle sample price) stays
 * client-side for the picker's display and never enters the payload. */
/** `edited`: the customer set this quantity by hand — adding or removing
 * another brand keeps it (picker state only; never sent in a request). */
export type ProductPick = { key: FineCategoryId; name: string; volumeMl: number; each?: number; image?: string; edited?: true };
export const WIZARD_STEP_IDS = ['event', 'guests', 'types', 'categories', 'build', 'extras', 'review'] as const;
export type WizardStepId = typeof WIZARD_STEP_IDS[number];
/** Add-ons the customer can ask about. 2 Dec 2026: setup/furniture/entertainment
 * were removed (not something we offer); decanters, snacks and delivery are
 * stocked in the shop or already run by us. */
export type ExtraShopKey = 'glassware' | 'decanters' | 'snacks';
export type ExtraProduct = { id: string; slug: string; name: string; image?: string; size?: string; price: number; quantity: number };
export type WizardExtras = { ice: boolean; glassware: boolean; packaging: boolean; staff: boolean; decanters: boolean; snacks: boolean; delivery: boolean; cocktails: boolean; cooling: boolean };
export const EMPTY_EXTRAS: WizardExtras = { ice: false, glassware: false, packaging: false, staff: false, decanters: false, snacks: false, delivery: false, cocktails: false, cooling: false };

export type WizardState = {
  occasion: OccasionId | '';
  city: string;
  /** Optional venue name/area — travels to the team in the brief notes. */
  venue: string;
  date: string;
  guests: string;
  /** Guests under 18 — planned against non-alcoholic rows only, never alcohol. */
  children: string;
  hours: string;
  pace: WizardPace;
  /** Share of adult guests who are men (0–100); brief data for the team's brand mix. */
  menPct: number;
  /** Share of adult guests likely to drink alcohol (0–100); brief data for the team's balance. */
  alcoholPct: number;
  /** Fine-grained selection (red wine, gin, tequila, …) — see lib/occasionCategories. */
  categories: FineCategoryId[];
  /** Chosen drink types (wine, beer, spirits, …) — scoped before categories. */
  types: WizardTypeId[];
  /** Per-type quantity adjustments (×0.5–×3) from the types step; absent = ×1. */
  typeScales: Partial<Record<WizardTypeId, number>>;
  /** Applied bar split ("Balance mix to my budget"); unset = automatic mix. */
  mixShares?: MixShares;
  /** Per-type price positioning (cheap/standard/premium) for the sample. */
  priceTiers: Partial<Record<WizardTypeId, PriceTier>>;
  /** Product-level choices from the build step's brand picker (offer id → units). */
  productQuantities: Record<string, number>;
  /** The chosen products' identity, captured at edit time (offer id → pick). */
  productPicks: Record<string, ProductPick>;
  productInputsKey?: string;
  buildMode: BuildMode;
  suggested: Record<string, number>;
  suggestionInputsKey?: string;
  items: BottleListItem[];
  extras: WizardExtras;
  /** Servers the customer set on the Extras card (unset = the recommendation). */
  servers?: number;
  /** Guests the cocktails & mocktails bar caters for (unset = every guest). */
  cocktailGuests?: number;
  /** Shop products picked on the glassware / decanters / snacks cards. `price`
   * is display-only (estimate); the request carries name + quantity only. */
  extraProducts?: Partial<Record<ExtraShopKey, ExtraProduct[]>>;
  preferredBrands: string;
  avoidBrands: string;
  notes: string;
  budgetRange: string;
  budgetAmount?: string;
  /** Gifting only: recipient groups (lib/giftingPlan.ts); `guests` mirrors their total. */
  giftGroups?: GiftGroup[];
  /** Gifting only: one recipient or groups (see giftModeOf). */
  giftMode?: GiftMode;
  bufferPct?: number;
  energyDrinkersPct?: number;
  sparklingService?: 'toast' | 'bar';
  categoryWeights?: Record<string, number>;
  step: WizardStepId;
};

/** Stated budget bands — a fact the customer shares, never a computed figure. */
export const BUDGET_RANGES = [
  'Under ₦250,000',
  '₦250,000 – ₦500,000',
  '₦500,000 – ₦1,000,000',
  '₦1,000,000 – ₦2,000,000',
  '₦2,000,000 – ₦5,000,000',
  '₦5,000,000 – ₦10,000,000',
  'Over ₦10,000,000',
] as const;

export const initialWizardState: WizardState = {
  occasion: '', city: '', venue: '', date: '', guests: '', children: '0', hours: '4', pace: 'mixed', menPct: 50, alcoholPct: 60,
  // Categories start unselected: the customer picks TYPES first, which
  // preselect each type's usual drinks, then refines on the categories step.
  // "Let our team decide" restores the full set; deselecting everything is
  // blocked by the stage gate.
  categories: [],
  types: [],
  typeScales: {},
  priceTiers: {},
  productQuantities: {},
  productPicks: {},
  buildMode: 'suggestions', suggested: {}, items: [],
  extras: { ...EMPTY_EXTRAS }, preferredBrands: '', avoidBrands: '', notes: '', budgetRange: '', step: 'event',
};

export type WizardErrors = Partial<Record<'occasion' | 'city' | 'date' | 'guests' | 'children' | 'hours' | 'types' | 'categories' | 'build' | 'notes' | 'preferredBrands' | 'avoidBrands' | 'budgetAmount', string>>;

const intIn = (raw: string, min: number, max: number) => {
  if (!/^\d+$/.test(raw.trim())) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
};

/** Per-step validation. The event gate reuses the brief rules verbatim. */
export function validateStep(state: WizardState, today: string): WizardErrors {
  const errors: WizardErrors = {};
  if (['categories', 'build'].includes(state.step) && state.budgetAmount &&
      (!/^\d+(?:\.\d{1,2})?$/.test(state.budgetAmount) || !Number.isSafeInteger(Math.round(Number(state.budgetAmount) * 100)))) {
    errors.budgetAmount = 'Enter a non-negative beverage budget with up to two decimal places.';
  }
  if (state.step === 'event') {
    const brief = prepareOccasionBrief({ occasion: state.occasion, city: state.city, date: state.date, guests: '', budget: '', notes: '' }, today);
    if (!brief.ok) {
      if (brief.errors.occasion) errors.occasion = brief.errors.occasion;
      if (brief.errors.city) errors.city = brief.errors.city;
      if (brief.errors.date) errors.date = brief.errors.date;
    }
    if (intIn(state.guests, 1, 999) === null) errors.guests = state.occasion === 'gifting' ? 'Choose one person, or enter how many people you are buying for.' : 'Enter a whole number of guests, at least 1.';
  } else if (state.step === 'guests') {
    // Gifting: recipient groups only; hours and children do not apply.
    if (state.occasion === 'gifting') {
      if (intIn(state.guests, 1, 999) === null) errors.guests = 'Add at least one recipient to a group.';
      return errors;
    }
    if (intIn(state.hours, 1, 12) === null) errors.hours = 'Enter an event length between 1 and 12 hours.';
    const children = intIn(state.children, 0, 999);
    if (children === null) errors.children = 'Enter a whole number of children, or 0.';
    else if (children > (intIn(state.guests, 1, 999) ?? 0)) errors.children = 'Children cannot exceed the total guest count.';
  } else if (state.step === 'types') {
    if (!state.types.length) errors.types = 'Choose at least one drink type.';
  } else if (state.step === 'categories') {
    if (!state.categories.length) errors.categories = 'Choose at least one drink category.';
  } else if (state.step === 'build') {
    const lines = Object.values(state.suggested).some(quantity => quantity >= 1);
    if (state.buildMode === 'suggestions' && !lines) errors.build = 'Add at least one drink to your list.';
    if (state.buildMode === 'own' && (state.items.length === 0 || validateBottleList(state.items))) errors.build = 'Add at least one bottle to your list.';
  } else if (state.step === 'extras') {
    if (state.notes.length > 500) errors.notes = 'Keep your note to 500 characters or fewer.';
    if (state.preferredBrands.length > 120) errors.preferredBrands = 'Keep preferred brands to 120 characters.';
    if (state.avoidBrands.length > 120) errors.avoidBrands = 'Keep avoided brands to 120 characters.';
  }
  return errors;
}

export type WizardAction =
  | { type: 'patch'; value: Partial<WizardState> }
  | { type: 'next'; today: string }
  | { type: 'back' }
  | { type: 'goTo'; step: WizardStepId }
  | { type: 'reset' }
  | { type: 'hydrate'; value: WizardState };

const forward = (step: WizardStepId): WizardStepId => WIZARD_STEP_IDS[Math.min(WIZARD_STEP_IDS.indexOf(step) + 1, WIZARD_STEP_IDS.length - 1)];
const backward = (step: WizardStepId): WizardStepId => WIZARD_STEP_IDS[Math.max(WIZARD_STEP_IDS.indexOf(step) - 1, 0)];

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'patch': return { ...state, ...action.value };
    case 'next': {
      if (Object.keys(validateStep(state, action.today)).length) return state;
      return { ...state, step: forward(state.step) };
    }
    case 'back': return { ...state, step: backward(state.step) };
    case 'goTo': return { ...state, step: action.step };
    case 'reset': return { ...initialWizardState };
    case 'hydrate': return { ...initialWizardState, ...action.value };
  }
}

/** Progress means the customer entered something of their own. An empty
 * category selection is the default; any picked category counts. */
export function hasWizardProgress(state: WizardState): boolean {
  return Boolean(
    state.occasion ||
    state.city.trim() ||
    state.venue.trim() ||
    state.items.length ||
    state.categories.length ||
    Object.values(state.suggested).some(quantity => quantity >= 1),
  );
}

const STORAGE_KEY = 'drinksharbour-occasion-wizard';
/**
 * Session slot for a plan. /occasions uses the bare key; each occasion page
 * (and /events) passes its own scope so a plan started on one page never
 * overwrites another.
 */
export const wizardStorageKey = (scope?: string) => (scope ? `${STORAGE_KEY}:${scope}` : STORAGE_KEY);
/** Re-validated read; anything unreadable is treated as no saved plan. */
export function readWizardState(scope?: string): WizardState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(wizardStorageKey(scope));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<WizardState>;
    if (!value || typeof value !== 'object') return null;
    const restored: WizardState = {
      occasion: (Object.hasOwn(OCCASION_LABELS, value.occasion as string) ? value.occasion : '') as WizardState['occasion'],
      city: typeof value.city === 'string' ? value.city.slice(0, 80) : '',
      venue: typeof value.venue === 'string' ? value.venue.slice(0, 120) : '',
      date: typeof value.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.date) ? value.date : '',
      guests: typeof value.guests === 'string' ? value.guests.slice(0, 12) : '',
      children: typeof value.children === 'string' && /^\d+$/.test(value.children) ? value.children.slice(0, 12) : '0',
      hours: typeof value.hours === 'string' && /^\d+$/.test(value.hours) ? value.hours.slice(0, 4) : '4',
      pace: value.pace === 'relaxed' || value.pace === 'lively' ? value.pace : 'mixed',
      menPct: typeof value.menPct === 'number' && Number.isFinite(value.menPct) ? Math.min(100, Math.max(0, Math.round(value.menPct))) : 50,
      alcoholPct: typeof value.alcoholPct === 'number' && Number.isFinite(value.alcoholPct) ? Math.min(100, Math.max(0, Math.round(value.alcoholPct))) : 60,
      categories: sanitizeFineCategories(value.categories),
      // Chosen types are explicit state; old saved plans (no types field) derive
      // them from their categories so nothing is lost on restore.
      types: Array.isArray(value.types) && (value.types as unknown[]).some(type => typeof type === 'string' && WIZARD_TYPE_IDS.includes(type as WizardTypeId))
        ? (value.types as unknown[]).filter((type): type is WizardTypeId => typeof type === 'string' && WIZARD_TYPE_IDS.includes(type as WizardTypeId))
        : typesOfFine(sanitizeFineCategories(value.categories)),
      mixShares: sanitizeMix(value.mixShares),
      typeScales: value.typeScales && typeof value.typeScales === 'object'
        ? Object.fromEntries(Object.entries(value.typeScales as Record<string, unknown>)
            .filter(([id, scale]) => WIZARD_TYPE_IDS.includes(id as WizardTypeId) && typeof scale === 'number' && Number.isFinite(scale) && scale >= 0.5 && scale <= 10)
            .slice(0, 8)) as Partial<Record<WizardTypeId, number>>
        : {},
      priceTiers: value.priceTiers && typeof value.priceTiers === 'object'
        ? Object.fromEntries(Object.entries(value.priceTiers as Record<string, unknown>)
            .filter(([id, tier]) => WIZARD_TYPE_IDS.includes(id as WizardTypeId) && (tier === 'cheap' || tier === 'standard' || tier === 'premium'))
            .slice(0, 8)) as Partial<Record<WizardTypeId, WizardState['priceTiers'][WizardTypeId]>
        >
        : {},
      productQuantities: value.productQuantities && typeof value.productQuantities === 'object'
        ? Object.fromEntries(Object.entries(value.productQuantities as Record<string, unknown>)
            .filter(([, quantity]) => typeof quantity === 'number' && Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= 9999)
            .slice(0, 40)) as Record<string, number>
        : {},
      productPicks: value.productPicks && typeof value.productPicks === 'object'
        ? Object.fromEntries(Object.entries(value.productPicks as Record<string, unknown>)
            .filter((entry): entry is [string, ProductPick] => {
              const pick = entry[1] as ProductPick | undefined;
              if (!pick || typeof pick.key !== 'string' || !isFineCategory(pick.key)) return false;
              return typeof pick.name === 'string' && pick.name.length > 0
                && typeof pick.volumeMl === 'number' && Number.isFinite(pick.volumeMl) && pick.volumeMl > 0
                && (pick.each === undefined || (typeof pick.each === 'number' && Number.isFinite(pick.each) && pick.each > 0))
                && (pick.image === undefined || typeof pick.image === 'string')
                && (pick.edited === undefined || pick.edited === true);
            }).slice(0, 40)) as Record<string, ProductPick>
        : {},
      buildMode: value.buildMode === 'own' ? 'own' : 'suggestions',
      suggestionInputsKey: typeof value.suggestionInputsKey === 'string' ? value.suggestionInputsKey.slice(0, 4000) : undefined,
      // Brand picks are live only while this signature matches — dropping it
      // on restore silently demoted every pick to a generic category row.
      productInputsKey: typeof value.productInputsKey === 'string' ? value.productInputsKey.slice(0, 4000) : undefined,
      suggested: value.suggested && typeof value.suggested === 'object'
        ? Object.fromEntries(Object.entries(value.suggested).filter(([, quantity]) => typeof quantity === 'number' && Number.isFinite(quantity) && quantity >= 0).slice(0, 20)) : {},
      items: Array.isArray(value.items) ? value.items.filter(item => Boolean(item) && typeof item.name === 'string' && item.name.trim().length > 0).slice(0, 20) : [],
      // Known keys only: a saved plan from before 2 Dec may still hold setup/furniture/entertainment.
      cocktailGuests: typeof value.cocktailGuests === 'number' && Number.isInteger(value.cocktailGuests) && value.cocktailGuests >= 1 && value.cocktailGuests <= 100000 ? value.cocktailGuests : undefined,
      extraProducts: value.extraProducts && typeof value.extraProducts === 'object'
        ? Object.fromEntries((['glassware', 'decanters', 'snacks'] as ExtraShopKey[]).map(key => [key, (Array.isArray((value.extraProducts as Record<string, unknown>)[key]) ? (value.extraProducts as Record<string, ExtraProduct[]>)[key] : [])
          .filter(entry => entry && typeof entry.id === 'string' && typeof entry.slug === 'string' && typeof entry.name === 'string' && Number.isInteger(entry.quantity) && entry.quantity >= 1 && entry.quantity <= 999)
          .slice(0, 12).map(entry => ({ id: entry.id, slug: entry.slug, name: entry.name.slice(0, 120), ...(typeof entry.image === 'string' ? { image: entry.image } : {}), ...(typeof entry.size === 'string' ? { size: entry.size.slice(0, 40) } : {}), price: typeof entry.price === 'number' && entry.price >= 0 ? entry.price : 0, quantity: entry.quantity }))]))
        : undefined,
      servers: typeof value.servers === 'number' && Number.isInteger(value.servers) && value.servers >= 1 && value.servers <= 500 ? value.servers : undefined,
      extras: Object.fromEntries(Object.keys(EMPTY_EXTRAS).map(key => [key, Boolean(value.extras && typeof value.extras === 'object' && (value.extras as Record<string, unknown>)[key] === true)])) as WizardExtras,
      preferredBrands: typeof value.preferredBrands === 'string' ? value.preferredBrands.slice(0, 120) : '',
      avoidBrands: typeof value.avoidBrands === 'string' ? value.avoidBrands.slice(0, 120) : '',
      notes: typeof value.notes === 'string' ? value.notes.slice(0, 500) : '',
      budgetAmount: typeof value.budgetAmount === 'string' && /^\d*(?:\.\d{0,2})?$/.test(value.budgetAmount) ? value.budgetAmount.slice(0, 15) : '',
      sparklingService: value.sparklingService === 'bar' ? 'bar' : 'toast',
      energyDrinkersPct: typeof value.energyDrinkersPct === 'number' && Number.isFinite(value.energyDrinkersPct) ? Math.max(0, Math.min(100, value.energyDrinkersPct)) : 0,
      bufferPct: typeof value.bufferPct === 'number' && Number.isFinite(value.bufferPct) ? Math.max(0, Math.min(30, value.bufferPct)) : 10,
      categoryWeights: value.categoryWeights && typeof value.categoryWeights === 'object' ? Object.fromEntries(Object.entries(value.categoryWeights).filter(([,v]) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100).slice(0,20)) : {},
      budgetRange: typeof value.budgetRange === 'string' ? value.budgetRange.slice(0, 60) : '',
      giftGroups: sanitizeGiftGroups(value.giftGroups),
      giftMode: value.giftMode === 'one' || value.giftMode === 'group' ? value.giftMode : undefined,
      step: WIZARD_STEP_IDS.includes(value.step as WizardStepId) ? (value.step as WizardStepId) : 'event',
    };
    return hasWizardProgress(restored) ? restored : null;
  } catch { return null; }
}

/** Persists the whole plan for this session, including where the customer stopped. */
export function writeWizardState(state: WizardState, scope?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(wizardStorageKey(scope), JSON.stringify(state));
  } catch { /* blocked storage only loses the draft */ }
}

export function clearWizardState(scope?: string): void {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(wizardStorageKey(scope)); } catch { /* ignore */ }
}
