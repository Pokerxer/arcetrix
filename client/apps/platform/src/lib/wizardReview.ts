/** Review step (2 Dec 2026 redesign): everything the customer chose, grouped
 * so nothing is hidden or summarised away — drinks per planner category with
 * every product and its quantity, then the add-ons with their counts. Pure.
 * Prices here are DISPLAY ONLY (estimate); the request never carries them. */
import { productLineCost, type PlanningOffer } from './occasionBudgetPlan';
import { FINE_CATEGORIES, FINE_CATEGORY_LABELS, type FineCategoryId } from './occasionCategories';
import { listEntry } from './occasionListCoverage';
import { servingSize } from './occasionQuantityPlan';
import { chosenRows } from './wizardProductPicks';
import { cocktailGuestsFor, coolingNeed, extrasCost, iceNeed, SERVICE_RATES, staffNeed } from './wizardExtras';
import { WIZARD_EXTRAS_LABELS } from './wizardBrief';
import { picksFor } from './wizardLivePlan';
import type { FineSuggestedLine } from './wizardQuantities';
import type { ExtraProduct, WizardExtras, WizardState } from './wizardState';
import type { BottleUnit } from './weddingBottleList';

/** 700 → "70cl", 1000 → "1L", 330 → "33cl" (same as the build step's rows). */
export function volumeText(ml: number): string {
  if (!(ml > 0)) return '';
  if (ml >= 1000) return `${Number((ml / 1000).toFixed(2))}L`;
  return ml % 10 === 0 ? `${ml / 10}cl` : `${ml}ml`;
}

/** "12 bottles", "1 can", "2 cartons" — the list's `cases` read as cartons. */
export function unitText(quantity: number, unit: BottleUnit): string {
  const word = unit === 'cases' ? 'carton' : unit === 'cans' ? 'can' : 'bottle';
  return `${quantity.toLocaleString('en-NG')} ${word}${quantity === 1 ? '' : 's'}`;
}

/** picked = a brand the customer chose · assumed = the team picks the brand ·
 * listed = a shop product on the customer's own list · source = not found in
 * the shop, our team sources it. */
export type ReviewProductStatus = 'picked' | 'assumed' | 'listed' | 'source';

export type ReviewProduct = {
  id: string;
  name: string;
  size: string;
  quantity: number;
  unit: BottleUnit;
  status: ReviewProductStatus;
  image?: string;
  href?: string;
  /** Price each (display only). */
  each?: number;
  /** Line estimate (pack price applied); undefined = not priced. */
  subtotal?: number;
  /** Assumed rows: the brands the estimate was priced with. */
  basis?: Array<{ id: string; name: string; size: string; units: number; image?: string; href?: string }>;
};

export type ReviewGroup = {
  key: string;
  label: string;
  /** Planner category (icon), when the group is one. */
  category?: FineCategoryId;
  products: ReviewProduct[];
  /** Own list: the guest plan's bottles for this category, for "plan ≈ N". */
  planned?: number;
};

export const SOURCE_GROUP = 'source';
export const OTHER_GROUP = 'other';

type Candidate = { category?: string; image?: string; slug?: string; sizes: Array<{ label: string; volumeMl?: number; price: number; packSize?: number; packPrice?: number }> } | null | undefined;

const ORDER = new Map<string, number>(FINE_CATEGORIES.map((category, index) => [category.id, index]));
const isFine = (key: string): key is FineCategoryId => ORDER.has(key);

/** Automatic plan: one group per category with bottles. Picked brands are
 * their own rows (what the request carries); a category without picks is one
 * "assumed" row (generic, as sent), with the brands the estimate used. */
export function suggestionGroups(state: WizardState, lines: FineSuggestedLine[], sample: PlanningOffer[], known: Record<string, PlanningOffer> = {}): ReviewGroup[] {
  return lines.filter(line => line.bottles > 0).map(line => {
    const picked = picksFor(state, line.key);
    const rows = chosenRows(state, line, sample, known).filter(row => row.units > 0);
    const category = isFine(line.key) ? line.key : undefined;
    if (picked.length) {
      return { key: line.key, label: line.label, category, products: rows.map(({ offer, units }) => {
        const pick = state.productPicks[offer.id];
        const image = offer.image ?? pick?.image;
        return { id: `auto-product-${offer.id}`, name: offer.name, size: offer.sizeLabel ?? volumeText(offer.volumeMl), quantity: units, unit: 'bottles' as const, status: 'picked' as const,
          ...(image ? { image } : {}), ...(offer.href ? { href: offer.href } : {}),
          ...(offer.price > 0 ? { each: offer.price, subtotal: productLineCost(offer, units) } : {}) };
      }) };
    }
    const priced = rows.length > 0 && rows.every(row => row.offer.price > 0);
    // Show the bottles the Build step totals (the brands' own sizes: 1 × 75cl
    // planned = 2 × 70cl), and say what was planned when the counts differ.
    const assumedSize = volumeText(servingSize(line.key, state.sparklingService).unitMl);
    const brandBottles = rows.reduce((sum, row) => sum + row.units, 0);
    const quantity = brandBottles > 0 ? brandBottles : line.bottles;
    return { key: line.key, label: line.label, category, products: [{
      id: `auto-${line.key}`, name: line.label,
      size: quantity === line.bottles ? `${assumedSize} (assumed)` : `Planned ${unitText(line.bottles, 'bottles')} of ${assumedSize}`,
      quantity, unit: 'bottles', status: 'assumed',
      ...(priced ? { subtotal: rows.reduce((sum, row) => sum + productLineCost(row.offer, row.units), 0) } : {}),
      ...(rows.length ? { basis: rows.map(row => ({ id: row.offer.id, name: row.offer.name, size: row.offer.sizeLabel ?? volumeText(row.offer.volumeMl), units: row.units, ...(row.offer.image ? { image: row.offer.image } : {}), ...(row.offer.href ? { href: row.offer.href } : {}) })) } : {}),
    }] };
  });
}

/** Own / pasted list: every line, grouped by the planner category of its shop
 * product (`candidates` by slug, from the product page). Generic "(assumed)"
 * rows left from automatic planning keep their category. Lines with no shop
 * product → "Our team will source"; shop products outside the plan's
 * categories → "Also on your list". */
export function ownListGroups(items: WizardState['items'], candidates: Record<string, Candidate>, lines: FineSuggestedLine[] = []): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  const planned = new Map(lines.map(line => [line.key, line.bottles]));
  const labels = new Map(lines.map(line => [line.key, line.label]));
  for (const item of items) {
    const quantity = Number(item.quantity) || 0;
    if (!(quantity > 0)) continue;
    const candidate = item.slug ? candidates[item.slug] : undefined;
    const autoKey = item.fromSuggestions && item.id.startsWith('auto-') && !item.id.startsWith('auto-product-') ? item.id.slice(5) : undefined;
    const key = autoKey ?? candidate?.category;
    const status: ReviewProductStatus = autoKey || (item.fromSuggestions && !item.productId) ? 'assumed' : item.productId || item.slug ? 'listed' : 'source';
    const groupKey = status === 'source' ? SOURCE_GROUP : key && isFine(key) ? key : OTHER_GROUP;
    if (!groups.has(groupKey)) {
      groups.set(groupKey, groupKey === SOURCE_GROUP ? { key: SOURCE_GROUP, label: 'Our team will source', products: [] }
        : groupKey === OTHER_GROUP ? { key: OTHER_GROUP, label: 'Also on your list', products: [] }
          : { key: groupKey, label: labels.get(groupKey) ?? FINE_CATEGORY_LABELS[groupKey as FineCategoryId], category: groupKey as FineCategoryId,
            ...(planned.get(groupKey) ? { planned: planned.get(groupKey) } : {}), products: [] });
    }
    const entry = listEntry(item.name, candidate, item.size, quantity, item.unit);
    const image = item.image ?? candidate?.image ?? undefined;
    const slug = item.slug ?? candidate?.slug;
    groups.get(groupKey)!.products.push({
      id: item.id, name: item.name, size: item.size, quantity, unit: item.unit, status,
      ...(image ? { image } : {}), ...(slug && status === 'listed' ? { href: `/product/${slug}` } : {}),
      ...(entry.unitPrice ? { each: entry.unitPrice, subtotal: entry.unitPrice * quantity } : {}),
    });
  }
  const rank = (key: string) => key === SOURCE_GROUP ? 1e6 : key === OTHER_GROUP ? 1e5 : ORDER.get(key) ?? 1e4;
  return [...groups.values()].sort((a, b) => rank(a.key) - rank(b.key));
}

/** Totals by unit across groups: "120 bottles · 48 cans · 2 cartons". */
export function unitTotals(groups: ReviewGroup[]): Array<{ unit: BottleUnit; quantity: number }> {
  return (['bottles', 'cans', 'cases'] as const).map(unit => ({ unit, quantity: groups.reduce((sum, group) => sum + group.products.filter(product => product.unit === unit).reduce((total, product) => total + product.quantity, 0), 0) }))
    .filter(entry => entry.quantity > 0);
}

/** Drinks estimate over the groups: priced lines and how many are not priced. */
export function groupsCost(groups: ReviewGroup[]): { cost: number; unpriced: number } {
  let cost = 0, unpriced = 0;
  for (const product of groups.flatMap(group => group.products)) {
    if (product.subtotal !== undefined) cost += product.subtotal; else unpriced++;
  }
  return { cost, unpriced };
}

export type ReviewExtra = {
  key: keyof WizardExtras;
  label: string;
  /** "26 bags (130kg)", "10 servers", "200 guests", "3 items" — or "To discuss". */
  quantity: string;
  detail?: string;
  /** ₦ estimate (display only); undefined = priced by the team. */
  total?: number;
  products?: ExtraProduct[];
  /** Services the cart can take (see occasionServiceProducts.ts): the count
   * to buy — ice bags, coolers, servers, cocktail guests. */
  units?: number;
};

const plural = (count: number, word: string) => `${count.toLocaleString('en-NG')} ${word}${count === 1 ? '' : 's'}`;

/** Every ticked add-on with its quantity, in the Extras step's order. */
export function reviewExtras(state: WizardState, lines: Array<{ key: string; bottles: number }>): ReviewExtra[] {
  const guests = state.occasion !== 'gifting' && /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
  const hours = Number(state.hours) || 0;
  const costs = new Map(extrasCost(state, lines).lines.map(line => [line.key, line]));
  const keys = (Object.keys(WIZARD_EXTRAS_LABELS) as Array<keyof WizardExtras>).filter(key => state.extras[key]);
  return keys.map(key => {
    const label = WIZARD_EXTRAS_LABELS[key];
    const cost = costs.get(key);
    const total = cost?.total;
    switch (key) {
      case 'ice': {
        const ice = iceNeed(lines, hours, state.sparklingService);
        return ice.bags > 0
          ? { key, label, units: ice.bags, quantity: plural(ice.bags, 'bag'), detail: `${ice.kg.toLocaleString('en-NG')}kg in ${SERVICE_RATES.iceBagKg}kg bags × ₦${SERVICE_RATES.iceBagPrice.toLocaleString('en-NG')}`, total }
          : { key, label, quantity: 'To discuss', detail: 'No cold drinks on the plan yet' };
      }
      case 'cooling': {
        const cooling = coolingNeed(lines, state.sparklingService);
        return cooling.coolers > 0
          ? { key, label, units: cooling.coolers, quantity: plural(cooling.coolers, 'cooler'), detail: `6ft × 3ft chest coolers for ${cooling.litres.toLocaleString('en-NG')} litres of cold drinks`, total }
          : { key, label, quantity: 'To discuss', detail: 'No cold drinks on the plan yet' };
      }
      case 'staff': {
        if (!(guests > 0)) return { key, label, quantity: 'To discuss' };
        const staff = staffNeed(guests, hours, state.servers);
        const own = staff.servers !== staff.recommended;
        return { key, label, units: staff.servers, quantity: plural(staff.servers, 'server'), detail: `${own ? `Your number (we suggest ${staff.recommended})` : `One per 20 guests`} · ₦${SERVICE_RATES.serverPerEvent.toLocaleString('en-NG')} each${staff.long ? ' · long event ×1.5' : ''}`, total };
      }
      case 'cocktails': {
        const served = cocktailGuestsFor(state);
        return served > 0 ? { key, label, units: served, quantity: plural(served, 'guest'), detail: `${served === guests ? 'Every guest' : `${served.toLocaleString('en-NG')} of ${guests.toLocaleString('en-NG')} guests`} · ₦5,000 per guest`, total } : { key, label, quantity: 'To discuss' };
      }
      case 'glassware': case 'decanters': case 'snacks': {
        const products = (state.extraProducts?.[key] ?? []).filter(entry => entry.quantity > 0);
        const count = products.reduce((sum, entry) => sum + entry.quantity, 0);
        return count > 0 ? { key, label, quantity: plural(count, 'item'), total, products } : { key, label, quantity: 'To discuss', detail: 'No products picked — our team will suggest some' };
      }
      default:
        return { key, label, quantity: 'To discuss' };
    }
  });
}
