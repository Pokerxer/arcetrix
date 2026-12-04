/** Extras step (2 Dec 2026 redesign): what each add-on means, and which ones
 * the plan suggests. Pure; suggestions are hints only — nothing is ticked or
 * priced for the customer, and the request still carries just the toggles. */
import type { WizardExtras, WizardState } from './wizardState';
import { servingSize } from './occasionQuantityPlan';

export const WIZARD_EXTRAS_DETAILS: Record<keyof WizardExtras, string> = {
  ice: 'Bagged ice cubes (5kg bags) for chilling and for drinks served over ice',
  cooling: 'Chest coolers delivered and kept stocked so drinks stay cold all event',
  glassware: 'Wine, flute, tumbler and highball glasses for your guests',
  packaging: 'Gift boxes, bags and ribbons for bottles you give away',
  staff: 'Servers to pour, serve and clear through the event',
  cocktails: 'Mixed cocktails and alcohol-free mocktails, made and served at your event',
  decanters: 'Crystal decanters and carafes for serving wine and spirits',
  snacks: 'Biscuits, fudge and treats to go with the drinks',
  delivery: 'We bring the order to your venue on a booked time',
};

/** Add-ons stocked in the shop: the card links to them. */
export const WIZARD_EXTRAS_SHOP: Partial<Record<keyof WizardExtras, string>> = {
  glassware: '/shop?category=glassware',
  decanters: '/shop?category=decanters-carafes',
  snacks: '/shop?category=snacks-treats',
};

const CHILLED = ['beer', 'cider', 'champagne', 'sparkling-wine', 'white-wine', 'rose-wine', 'cocktails', 'soft-drinks', 'water', 'juice', 'malt-drinks', 'energy-drinks'];
const POURED = ['red-wine', 'white-wine', 'rose-wine', 'fortified-wine', 'champagne', 'sparkling-wine', 'gin', 'vodka', 'tequila', 'whisky', 'brandy', 'rum', 'liqueurs'];
const SERVED_OVER_ICE = ['gin', 'vodka', 'tequila', 'whisky', 'brandy', 'rum', 'liqueurs', 'cocktails'];

/** PLACEHOLDER Abuja rates (2 Dec 2026, user: "use typical Abuja rates").
 * Public data was thin: a Leadership report put a party bag of ice (20 pure-
 * water sachets ≈ 10kg) at ₦1,000–₦2,000; event staff rates are not
 * published, only monthly waiter pay (₦60k–₦150k). One role, "servers"
 * (user, 2 Dec: not bartenders + waiters). Replace these with the
 * team's real prices — every figure in the planner reads from here. */
export const SERVICE_RATES = {
  /** Ice cubes: 5kg bag ₦2,300 (user price, 2 Dec 2026). */
  iceBagKg: 5, iceBagPrice: 2300,
  serverPerEvent: 20000,
  /** Cooling service: one chest cooler per this many litres of cold drinks. */
  /** 6ft × 3ft chest coolers (≈1.5m³ inside; with ice ≈ 600 litres of drinks), ₦50,000 each (user, 2 Dec 2026). */
  coolerLitres: 600, coolerPerEvent: 50000,
  /** Cooling service starts from ₦50,000 (user price, 2 Dec 2026): the minimum charge. */
  coolingMinimum: 50000,
  /** Staff rates cover up to this many hours; longer events cost ×longEventFactor. */
  standardHours: 6, longEventFactor: 1.5,
};
/** Rules of thumb (our team confirms on the day). */
export const ICE_RULES = { kgPerLitreChilled: 0.5, topUpPerHourAfter2: 0.1, maxTopUp: 0.5, kgPerDrinkOverIce: 0.15 };
export const GUESTS_PER_SERVER = 20;
const STAFF_FROM_GUESTS = 80;

type PlanLine = { key: string; bottles: number };

/** Ice for the plan: chill every cold drink (½ kg per litre), top up in the
 * heat (+10% per hour after the first 2, at most +50%), plus ice in the glass
 * for spirits and cocktails (0.15 kg per drink). Whole 5kg bags of ice cubes. */
export function iceNeed(lines: PlanLine[], hours: number, sparklingService: 'toast' | 'bar' = 'toast'): { kg: number; bags: number; cost: number; litres: number; drinksOverIce: number } {
  let litres = 0, drinksOverIce = 0;
  for (const line of lines) {
    if (!(line.bottles > 0)) continue;
    const { unitMl, servingMl } = servingSize(line.key, sparklingService);
    if (CHILLED.includes(line.key)) litres += line.bottles * unitMl / 1000;
    if (SERVED_OVER_ICE.includes(line.key)) drinksOverIce += Math.floor(line.bottles * unitMl / servingMl);
  }
  const topUp = Math.min(ICE_RULES.maxTopUp, ICE_RULES.topUpPerHourAfter2 * Math.max(0, (Number(hours) || 0) - 2));
  const kg = Math.ceil(litres * ICE_RULES.kgPerLitreChilled * (1 + topUp) + drinksOverIce * ICE_RULES.kgPerDrinkOverIce);
  const bags = Math.ceil(kg / SERVICE_RATES.iceBagKg);
  return { kg, bags, cost: bags * SERVICE_RATES.iceBagPrice, litres: Math.round(litres), drinksOverIce };
}

/** Servers: one per 20 guests (children included — they are served too), at
 * least one, at the event rate; longer than 6 hours costs ×1.5. */
export function staffNeed(guests: number, hours: number, chosen?: number): { servers: number; recommended: number; cost: number; long: boolean } {
  if (!(guests > 0)) return { servers: 0, recommended: 0, cost: 0, long: false };
  const recommended = Math.max(1, Math.ceil(guests / GUESTS_PER_SERVER));
  // The customer's own number (from the card's −/+) wins over the recommendation.
  const servers = chosen && chosen >= 1 ? Math.round(chosen) : recommended;
  const long = (Number(hours) || 0) > SERVICE_RATES.standardHours;
  return { servers, recommended, cost: Math.round(servers * SERVICE_RATES.serverPerEvent * (long ? SERVICE_RATES.longEventFactor : 1)), long };
}

const plural = (count: number, word: string) => `${count.toLocaleString('en-NG')} ${word}${count === 1 ? '' : 's'}`;

/** Add-ons sold per guest (user price, 2 Dec 2026). Display only: the request
 * carries the toggle, never the price. */
export const EXTRAS_PER_GUEST: Partial<Record<keyof WizardExtras, number>> = { cocktails: 5000 };

export type ExtrasCostLine = { key: keyof WizardExtras; detail: string; total: number };

/** ₦ for the chosen priced add-ons: per-guest ones (all guests — children get
 * mocktails), ice from the plan's drinks, servers from guests and hours. */
/** Cooling service: 6ft × 3ft chest coolers for the plan's cold drinks (at least one). */
export function coolingNeed(lines: PlanLine[], sparklingService: 'toast' | 'bar' = 'toast'): { coolers: number; cost: number; litres: number } {
  const litres = lines.reduce((sum, line) => sum + (CHILLED.includes(line.key) && line.bottles > 0 ? line.bottles * servingSize(line.key, sparklingService).unitMl / 1000 : 0), 0);
  const coolers = litres > 0 ? Math.max(1, Math.ceil(litres / SERVICE_RATES.coolerLitres)) : 0;
  return { coolers, cost: coolers > 0 ? Math.max(SERVICE_RATES.coolingMinimum, coolers * SERVICE_RATES.coolerPerEvent) : 0, litres: Math.round(litres) };
}

/** Guests the cocktails & mocktails bar caters for: the customer's number, else everyone. */
export function cocktailGuestsFor(state: Pick<WizardState, 'guests' | 'occasion'> & { cocktailGuests?: number }): number {
  const guests = state.occasion !== 'gifting' && /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
  return state.cocktailGuests && state.cocktailGuests >= 1 ? state.cocktailGuests : guests;
}

export function extrasCost(state: Pick<WizardState, 'extras' | 'guests' | 'occasion'> & Partial<Pick<WizardState, 'children' | 'hours' | 'sparklingService' | 'servers' | 'cocktailGuests' | 'extraProducts'>>, lines: PlanLine[] = []): { total: number; lines: ExtrasCostLine[] } {
  const guests = state.occasion !== 'gifting' && /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
  const out: ExtrasCostLine[] = [];
  const served = cocktailGuestsFor(state);
  if (guests > 0) for (const [key, perGuest] of Object.entries(EXTRAS_PER_GUEST) as Array<[keyof WizardExtras, number]>) {
    if (state.extras[key]) out.push({ key, detail: `₦${perGuest.toLocaleString('en-NG')} × ${served.toLocaleString('en-NG')} guests`, total: perGuest * served });
  }
  // Products picked from the shop on the glassware / decanters / snacks cards.
  for (const key of ['glassware', 'decanters', 'snacks'] as const) {
    const picked = state.extras[key] ? state.extraProducts?.[key] ?? [] : [];
    const count = picked.reduce((sum, entry) => sum + entry.quantity, 0);
    if (count > 0) out.push({ key, detail: plural(count, 'item'), total: picked.reduce((sum, entry) => sum + entry.price * entry.quantity, 0) });
  }
  if (state.extras.ice) {
    const ice = iceNeed(lines, Number(state.hours) || 0, state.sparklingService);
    if (ice.bags > 0) out.push({ key: 'ice', detail: `${ice.kg.toLocaleString('en-NG')}kg · ${plural(ice.bags, 'bag')} × ₦${SERVICE_RATES.iceBagPrice.toLocaleString('en-NG')}`, total: ice.cost });
  }
  if (state.extras.cooling) {
    const cooling = coolingNeed(lines, state.sparklingService);
    if (cooling.coolers > 0) out.push({ key: 'cooling', detail: `${plural(cooling.coolers, 'cooler')} for ${cooling.litres.toLocaleString('en-NG')} litres · from ₦${SERVICE_RATES.coolingMinimum.toLocaleString('en-NG')}`, total: cooling.cost });
  }
  if (state.extras.staff && guests > 0) {
    const staff = staffNeed(guests, Number(state.hours) || 0, state.servers);
    out.push({ key: 'staff', detail: `${plural(staff.servers, 'server')} × ₦${SERVICE_RATES.serverPerEvent.toLocaleString('en-NG')}${staff.long ? ' · long event ×1.5' : ''}`, total: staff.cost });
  }
  return { total: out.reduce((sum, line) => sum + line.total, 0), lines: out };
}

export type ExtraSuggestion = { key: keyof WizardExtras; reason: string };

/** Add-ons the plan points to, with the reason in plain words. */
export function suggestedExtras(state: Pick<WizardState, 'occasion' | 'guests' | 'children' | 'categories'> & { city?: string; hours?: string; sparklingService?: 'toast' | 'bar' }, lines: PlanLine[] = []): ExtraSuggestion[] {
  const guests = /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
  if (state.occasion === 'gifting') return [{ key: 'packaging', reason: 'Gifts usually go out boxed or wrapped' }];
  const out: ExtraSuggestion[] = [];
  const chilled = state.categories.some(id => CHILLED.includes(id));
  const ice = iceNeed(lines, Number(state.hours) || 0, state.sparklingService);
  if (chilled && guests > 0 && ice.kg > 0) out.push({ key: 'ice', reason: `About ${ice.litres.toLocaleString('en-NG')} litres to chill${ice.drinksOverIce ? ` and ${ice.drinksOverIce.toLocaleString('en-NG')} drinks over ice` : ''} — ${ice.kg.toLocaleString('en-NG')}kg (${plural(ice.bags, 'bag')})` });
  const cooling = coolingNeed(lines, state.sparklingService);
  if (chilled && guests > 0 && cooling.litres >= 50) out.push({ key: 'cooling', reason: `${cooling.litres.toLocaleString('en-NG')} litres of cold drinks — ${plural(cooling.coolers, 'chest cooler')} on site` });
  if (state.categories.some(id => POURED.includes(id)) && guests > 0) out.push({ key: 'glassware', reason: 'Wine, toasts and spirits are poured into glasses' });
  if (guests >= STAFF_FROM_GUESTS) {
    const staff = staffNeed(guests, Number(state.hours) || 0);
    out.push({ key: 'staff', reason: `${guests.toLocaleString('en-NG')} guests — ${plural(staff.servers, 'server')} (one per ${GUESTS_PER_SERVER} guests)` });
  }
  if (/abuja/i.test(state.city ?? '')) out.push({ key: 'delivery', reason: 'Same-day delivery for eligible Abuja orders' });
  return out;
}

/** Turn the suggested add-ons on (never turns any off). */
export function withSuggestedExtras(extras: WizardExtras, suggestions: ExtraSuggestion[]): WizardExtras {
  return suggestions.reduce((next, entry) => ({ ...next, [entry.key]: true }), { ...extras });
}
