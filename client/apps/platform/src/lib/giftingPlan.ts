/**
 * Gifting math for the 7-step planner (occasion = 'gifting').
 *
 * Parties are sized by consumption (guests × hours × pace); gifts are not.
 * A gift plan is a set of recipient GROUPS, each with a count, a budget per
 * gift and a gift format:
 *   single  → 1 bottle
 *   pair    → 1 bottle + 1 alcohol-free bottle (2 bottles if no alcohol-free
 *             category is chosen)
 *   hamper  → 2 bottles + 1 alcohol-free item (3 bottles likewise)
 * An alcohol-free group gets every item from the alcohol-free categories.
 * Items of each kind are shared across the chosen categories of that kind by
 * largest remainder (catalogue order), so the total is exact. No buffer —
 * gifts are counted, not poured. No prices here: the budget only becomes the
 * plan's total (`giftBudgetTotal`) for the planner's live-offer sampling.
 */
import { FINE_CATEGORIES, typeOfFine } from './occasionCategories';
import type { FineSuggestedLine } from './wizardQuantities';

export const GIFT_FORMATS = {
  single: { label: 'One bottle', items: 1, alcoholic: 1 },
  pair: { label: 'Bottle + alcohol-free', items: 2, alcoholic: 1 },
  hamper: { label: 'Hamper of 3', items: 3, alcoholic: 2 },
} as const;
export type GiftFormat = keyof typeof GIFT_FORMATS;

export type GiftGroup = {
  id: string;
  label: string;
  recipients: number;
  /** Naira per gift; 0 = no budget set. */
  budget: number;
  format: GiftFormat;
  alcoholFree: boolean;
};

/** Gifting audience: one recipient (simple form) or recipient groups. */
export type GiftMode = 'one' | 'group';

/** Explicit mode, else inferred: a plan for exactly one person is 'one'. */
export const giftModeOf = (mode: GiftMode | undefined, guests: string): GiftMode => mode ?? (guests === '1' ? 'one' : 'group');

export const GIFT_LIMITS = { maxGroups: 6, maxRecipients: 999, maxBudget: 10_000_000 } as const;

export const newGiftGroup = (id: string, recipients = 0): GiftGroup =>
  ({ id, label: '', recipients, budget: 0, format: 'single', alcoholFree: false });

const isFormat = (value: unknown): value is GiftFormat => typeof value === 'string' && Object.hasOwn(GIFT_FORMATS, value);
const intIn = (value: unknown, max: number) => (typeof value === 'number' && Number.isSafeInteger(value) ? Math.min(max, Math.max(0, value)) : 0);

/** Re-validated groups (storage, links); unreadable entries are dropped. */
export function sanitizeGiftGroups(value: unknown): GiftGroup[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, GIFT_LIMITS.maxGroups).flatMap((raw, index) => {
    if (!raw || typeof raw !== 'object') return [];
    const group = raw as Partial<GiftGroup>;
    return [{
      id: typeof group.id === 'string' && group.id ? group.id.slice(0, 24) : `g${index + 1}`,
      label: typeof group.label === 'string' ? group.label.slice(0, 40) : '',
      recipients: intIn(group.recipients, GIFT_LIMITS.maxRecipients),
      budget: intIn(group.budget, GIFT_LIMITS.maxBudget),
      format: isFormat(group.format) ? group.format : 'single',
      alcoholFree: group.alcoholFree === true,
    }];
  });
}

export const giftRecipients = (groups: readonly GiftGroup[]) => groups.reduce((sum, group) => sum + group.recipients, 0);

/** Total naira budget across groups that set one (null when none did). */
export function giftBudgetTotal(groups: readonly GiftGroup[]): number | null {
  const budgeted = groups.filter(group => group.budget > 0 && group.recipients > 0);
  return budgeted.length ? budgeted.reduce((sum, group) => sum + group.budget * group.recipients, 0) : null;
}

/** Bottles of each kind a group needs. */
export function groupItems(group: GiftGroup, hasAlcoholFree: boolean, hasAlcoholic: boolean): { alcoholic: number; alcoholFree: number } {
  const format = GIFT_FORMATS[group.format];
  const total = group.recipients * format.items;
  if (group.alcoholFree) return { alcoholic: 0, alcoholFree: total };
  if (!hasAlcoholic) return { alcoholic: 0, alcoholFree: total };
  const alcoholic = hasAlcoholFree ? group.recipients * format.alcoholic : total;
  return { alcoholic, alcoholFree: total - alcoholic };
}

function share(total: number, keys: string[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!keys.length || total <= 0) return out;
  const base = Math.floor(total / keys.length);
  let remainder = total - base * keys.length;
  for (const key of keys) {
    out.set(key, base + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder--;
  }
  return out;
}

const LABELS = new Map(FINE_CATEGORIES.map(category => [category.id as string, category.label]));
const ORDER = new Map(FINE_CATEGORIES.map((category, index) => [category.id as string, index]));

/** Plan lines for a gift plan, in the planner's line shape. */
export function giftingLines(groups: readonly GiftGroup[], categories: readonly string[]): FineSuggestedLine[] {
  const chosen = [...new Set(categories)].sort((a, b) => (ORDER.get(a) ?? 99) - (ORDER.get(b) ?? 99));
  const alcoholicKeys = chosen.filter(id => typeOfFine(id) !== 'non-alcoholic');
  const freeKeys = chosen.filter(id => typeOfFine(id) === 'non-alcoholic' && id !== 'water');
  let alcoholic = 0, alcoholFree = 0;
  for (const group of groups) {
    const items = groupItems(group, freeKeys.length > 0, alcoholicKeys.length > 0);
    alcoholic += items.alcoholic;
    alcoholFree += items.alcoholFree;
  }
  const quantities = new Map([...share(alcoholic, alcoholicKeys), ...share(alcoholFree, freeKeys)]);
  const recipients = giftRecipients(groups);
  return chosen.filter(id => quantities.has(id)).map(id => {
    const bottles = quantities.get(id) ?? 0;
    const isAlcoholic = typeOfFine(id) !== 'non-alcoholic';
    const pool = isAlcoholic ? alcoholicKeys.length : freeKeys.length;
    return {
      key: id, label: LABELS.get(id) ?? id, bottles, alcoholic: isAlcoholic, step: 1,
      math: `${isAlcoholic ? alcoholic : alcoholFree} ${isAlcoholic ? 'alcoholic' : 'alcohol-free'} gift items for ${recipients} recipients, shared across ${pool} ${pool === 1 ? 'category' : 'categories'} → ${bottles}.`,
    };
  }).filter(line => line.bottles > 0);
}

/** Groups that cannot be filled with the chosen categories (e.g. alcohol-free recipients but no alcohol-free drink chosen). */
export function unfilledGiftGroups(groups: readonly GiftGroup[], categories: readonly string[]): GiftGroup[] {
  const hasFree = categories.some(id => typeOfFine(id) === 'non-alcoholic' && id !== 'water');
  const hasAlcoholic = categories.some(id => typeOfFine(id) !== 'non-alcoholic');
  return groups.filter(group => group.recipients > 0 && (group.alcoholFree || !hasAlcoholic ? !hasFree : false));
}
