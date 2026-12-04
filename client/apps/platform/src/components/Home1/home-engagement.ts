/**
 * Pure helpers for the homepage engagement sections (Stage 2 of the storefront
 * engagement redesign). Kept free of React so `node --test` can cover them.
 */

/** Price ceiling for the "Under ₦25k" shelf on Featured Products. */
export const BUDGET_SHELF_MAX = 25_000;

export type ShelfKey = 'all' | 'budget' | 'staff' | 'gift';

/** Shelves filtered from the featured list itself; the others come from admin flags. */
export type PriceShelfKey = 'all' | 'budget';

type Priced = { price?: number | null };

/** Products that belong on a shelf. Unpriced products never count as "budget". */
export function shelfProducts<T extends Priced>(products: T[], shelf: PriceShelfKey): T[] {
  if (shelf === 'all') return products;
  return products.filter((p) => typeof p.price === 'number' && p.price > 0 && p.price <= BUDGET_SHELF_MAX);
}

/**
 * Shelf tabs worth showing. A tab that would be empty, or identical to "All",
 * is hidden — with only "All" left, no tab row is shown at all. Staff picks /
 * Gift-ready are admin-flagged lists (`isStaffPick` / `isGiftReady`), shown
 * whenever they have products.
 */
export function visibleShelves<T extends Priced>(
  products: T[],
  flagged: { staff?: unknown[] | null; gift?: unknown[] | null } = {},
): ShelfKey[] {
  const keys: ShelfKey[] = [];
  const budget = shelfProducts(products, 'budget').length;
  if (budget > 0 && budget < products.length) keys.push('budget');
  if (flagged.staff?.length) keys.push('staff');
  if (flagged.gift?.length) keys.push('gift');
  return keys.length ? ['all', ...keys] : [];
}

type CartLine = { name?: string | null; quantity?: number | null };

/** One-line summary for the homepage cart reminder, or null when the cart is empty. */
export function cartReminderSummary(items: CartLine[] | null | undefined): { count: number; text: string } | null {
  const lines = Array.isArray(items) ? items : [];
  const count = lines.reduce((sum, item) => sum + Math.max(1, Math.floor(Number(item?.quantity) || 1)), 0);
  if (lines.length === 0) return null;
  const first = String(lines[0]?.name || '').trim() || 'Your drink';
  const others = lines.length - 1;
  const text = others > 0 ? `${first} and ${others} more` : first;
  return { count, text };
}

/** Taste starters for the "Need help choosing a drink?" strip. */
export const TASTE_PROMPTS: ReadonlyArray<{ label: string; prompt: string }> = [
  { label: 'Sweet', prompt: 'I like sweet drinks. What would you recommend?' },
  { label: 'Fruity', prompt: 'I like fruity drinks. What would you recommend?' },
  { label: 'Smoky', prompt: 'I like smoky drinks. What would you recommend?' },
  { label: 'Dry', prompt: 'I prefer dry drinks. What would you recommend?' },
  { label: 'Smooth', prompt: 'I want something smooth and easy to drink. What would you recommend?' },
];

/** Event the storefront chatbot listens for: opens it with an optional draft. */
export const OPEN_CHATBOT_EVENT = 'open-chatbot';

export type PostBottle = { name: string; slug: string };

// Markdown product links as the blog editor writes them: [Name](/product/slug)
const PRODUCT_LINK = /\[([^\]\n]{2,120})\]\(\/product\/([a-z0-9-]+)\/?(?:[?#][^)\s]*)?\)/g;

/**
 * Bottles a blog post links to, in reading order (text and list items of every
 * content block), de-duplicated by slug. Names are the post's own link text —
 * no catalogue lookup — and `total` counts every distinct bottle linked.
 */
export function postBottles(content: unknown, max = 3): { bottles: PostBottle[]; total: number } {
  if (!Array.isArray(content)) return { bottles: [], total: 0 };
  const seen = new Map<string, PostBottle>();
  for (const block of content as any[]) {
    const parts = [typeof block?.text === 'string' ? block.text : '', ...(Array.isArray(block?.items) ? block.items : [])];
    for (const part of parts) {
      if (typeof part !== 'string') continue;
      for (const [, rawName, slug] of part.matchAll(PRODUCT_LINK)) {
        const name = rawName.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
        if (name && !seen.has(slug)) seen.set(slug, { name, slug });
      }
    }
  }
  const all = [...seen.values()];
  return { bottles: all.slice(0, max), total: all.length };
}
