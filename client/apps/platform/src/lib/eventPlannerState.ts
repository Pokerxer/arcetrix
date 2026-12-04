import { isExtendedOccasion, OCCASION_LABELS, prepareOccasionBrief } from './occasionBrief';
import { sanitizeFineCategories, type FineCategoryId } from './occasionCategories';
import { PACE_MULTIPLIERS, WIZARD_PACE_LABELS, EMPTY_EXTRAS, type WizardExtras, type WizardPace } from './wizardState';

/**
 * State for the /events Smart Event Planner — the procurement-grade sibling of
 * the /occasions enquiry wizard. Prices, cart transfer and business-requests
 * staging live here; the /occasions contracts (no price math, no order writes)
 * belong to that surface and are not weakened by this one.
 */
export const EVENT_STAGE_IDS = ['info', 'guests', 'requirements', 'method', 'products', 'services', 'review', 'done'] as const;
export type EventStageId = typeof EVENT_STAGE_IDS[number];

export type EventPace = WizardPace;
export const EVENT_PACE_LABELS = WIZARD_PACE_LABELS;
export const EVENT_PACE_MULTIPLIERS = PACE_MULTIPLIERS;

export type EventPlanState = {
  name: string;
  eventType: string;
  venue: string;
  city: string;
  date: string;
  /** Stated budget in naira — the planner tracks spend against it. */
  budget: string;
  guests: string;
  children: string;
  hours: string;
  pace: EventPace;
  menPct: number;
  alcoholPct: number;
  categories: FineCategoryId[];
  planningMode: 'self' | 'recommended';
  services: WizardExtras;
  step: EventStageId;
};

export const initialEventState: EventPlanState = {
  name: '', eventType: '', venue: '', city: '', date: '', budget: '',
  guests: '', children: '0', hours: '4', pace: 'mixed', menPct: 50, alcoholPct: 60,
  // Categories start unselected (drinks.ng flow): the customer picks them
  // and the priced plan populates in real time. The stage gate requires at
  // least one; the occasion presets still shape the guest profile.
  categories: [], planningMode: 'recommended',
  services: { ...EMPTY_EXTRAS }, step: 'info',
};

export type EventErrors = Partial<Record<'eventType' | 'city' | 'date' | 'budget' | 'guests' | 'children' | 'hours' | 'requirements', string>>;

const intIn = (raw: string, min: number, max: number) => {
  if (!/^\d+$/.test(raw.trim())) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
};

/** Per-stage validation; info reuses the shared brief rules for type/city/date. */
export function validateEventStage(state: EventPlanState, today: string): EventErrors {
  const errors: EventErrors = {};
  if (state.step === 'info') {
    const brief = prepareOccasionBrief({ occasion: state.eventType, city: state.city, date: state.date, guests: '', budget: '', notes: '' }, today);
    if (!brief.ok) {
      if (brief.errors.occasion) errors.eventType = brief.errors.occasion;
      if (brief.errors.city) errors.city = brief.errors.city;
      if (brief.errors.date) errors.date = brief.errors.date;
    }
    if (intIn(state.guests, 1, 9999) === null) errors.guests = 'Enter a whole number of guests, at least 1.';
    if (state.budget && (!/^\d+$/.test(state.budget.trim()) || Number(state.budget) > 10_000_000_000)) errors.budget = 'Enter your budget in naira as a plain number.';
  } else if (state.step === 'guests') {
    if (intIn(state.guests, 1, 9999) === null) errors.guests = 'Enter a whole number of guests, at least 1.';
    if (intIn(state.hours, 1, 12) === null) errors.hours = 'Enter an event length between 1 and 12 hours.';
    const children = intIn(state.children, 0, 9999);
    if (children === null) errors.children = 'Enter a whole number of children, or 0.';
    else if (children > (intIn(state.guests, 1, 9999) ?? 0)) errors.children = 'Children cannot exceed the total guest count.';
  } else if (state.step === 'requirements') {
    if (!state.categories.length) errors.requirements = 'Choose at least one drink category.';
  }
  return errors;
}

export type EventAction =
  | { type: 'patch'; value: Partial<EventPlanState> }
  | { type: 'next'; today: string }
  | { type: 'back' }
  | { type: 'goTo'; step: EventStageId }
  | { type: 'reset' }
  | { type: 'hydrate'; value: EventPlanState };

const forward = (step: EventStageId): EventStageId => EVENT_STAGE_IDS[Math.min(EVENT_STAGE_IDS.indexOf(step) + 1, EVENT_STAGE_IDS.length - 1)];
const backward = (step: EventStageId): EventStageId => EVENT_STAGE_IDS[Math.max(EVENT_STAGE_IDS.indexOf(step) - 1, 0)];

export function eventReducer(state: EventPlanState, action: EventAction): EventPlanState {
  switch (action.type) {
    case 'patch': return { ...state, ...action.value };
    case 'next': return Object.keys(validateEventStage(state, action.today)).length ? state : { ...state, step: forward(state.step) };
    case 'back': return { ...state, step: backward(state.step) };
    case 'goTo': return { ...state, step: action.step };
    case 'reset': return { ...initialEventState };
    case 'hydrate': return { ...initialEventState, ...action.value };
  }
}

const STAGE_KEY = 'drinksharbour-event-planner';

/** Resumable current plan (session). Returns null when nothing meaningful was entered. */
export function hasEventProgress(state: EventPlanState): boolean {
  return Boolean(
    state.eventType || state.city.trim() || state.venue.trim() || state.budget.trim() || state.name.trim() ||
    Object.keys(state.services).some(key => state.services[key as keyof WizardExtras]) ||
    state.categories.length,
  );
}

export function readEventState(): EventPlanState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<EventPlanState>;
    if (!value || typeof value !== 'object') return null;
    const restored: EventPlanState = {
      ...initialEventState,
      name: typeof value.name === 'string' ? value.name.slice(0, 80) : '',
      eventType: isExtendedOccasion(value.eventType as string) ? (value.eventType as string) : '',
      venue: typeof value.venue === 'string' ? value.venue.slice(0, 120) : '',
      city: typeof value.city === 'string' ? value.city.slice(0, 80) : '',
      date: typeof value.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.date) ? value.date : '',
      budget: typeof value.budget === 'string' && /^\d+$/.test(value.budget) ? value.budget.slice(0, 12) : '',
      guests: typeof value.guests === 'string' && /^\d+$/.test(value.guests) ? value.guests.slice(0, 5) : '',
      children: typeof value.children === 'string' && /^\d+$/.test(value.children) ? value.children.slice(0, 5) : '0',
      hours: typeof value.hours === 'string' && /^\d+$/.test(value.hours) ? value.hours.slice(0, 3) : '4',
      pace: value.pace === 'relaxed' || value.pace === 'lively' ? value.pace : 'mixed',
      menPct: typeof value.menPct === 'number' && Number.isFinite(value.menPct) ? Math.min(100, Math.max(0, Math.round(value.menPct))) : 50,
      alcoholPct: typeof value.alcoholPct === 'number' && Number.isFinite(value.alcoholPct) ? Math.min(100, Math.max(0, Math.round(value.alcoholPct))) : 60,
      categories: sanitizeFineCategories(value.categories),
      planningMode: value.planningMode === 'self' ? 'self' : 'recommended',
      services: { ...EMPTY_EXTRAS, ...(value.services && typeof value.services === 'object' ? value.services : {}) },
      step: EVENT_STAGE_IDS.includes(value.step as EventStageId) ? (value.step as EventStageId) : 'info',
    };
    return hasEventProgress(restored) ? restored : null;
  } catch { return null; }
}

export function writeEventState(state: EventPlanState): void {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.setItem(STAGE_KEY, JSON.stringify(state)); } catch { /* blocked storage only loses the plan */ }
}

export function clearEventState(): void {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(STAGE_KEY); } catch { /* ignore */ }
}

/** Saved plans: named, dated, capped — the customer manages several events. */
const SAVED_KEY = 'drinksharbour-event-plans';
export type SavedEventPlan = { id: string; savedAt: string; state: EventPlanState };

export function readSavedPlans(): SavedEventPlan[] {
  if (typeof window === 'undefined') return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(SAVED_KEY) ?? '[]') as SavedEventPlan[];
    return Array.isArray(rows) ? rows.filter(row => row && typeof row.id === 'string' && row.state && typeof row.state === 'object').slice(0, 12) : [];
  } catch { return []; }
}

export function saveEventPlan(state: EventPlanState): SavedEventPlan[] {
  const plans = readSavedPlans();
  const entry: SavedEventPlan = {
    id: `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    savedAt: new Date().toISOString(),
    state: { ...state, name: state.name.trim() || `${state.eventType ? state.eventType.replace('-', ' ') : 'Event'} plan` },
  };
  const next = [entry, ...plans.filter(plan => plan.id !== entry.id)].slice(0, 12);
  try { window.localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* full storage keeps the session plan */ }
  return next;
}

export function deleteSavedPlan(id: string): SavedEventPlan[] {
  const next = readSavedPlans().filter(plan => plan.id !== id);
  try { window.localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}
