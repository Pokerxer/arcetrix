export const BOTTLE_UNITS = ['bottles', 'cans', 'cases'] as const;
export type BottleUnit = typeof BOTTLE_UNITS[number];
export type BottleSizeOption = { label: string; price?: number };
export type BottleChoice = { name: string; productId?: string; slug?: string; image?: string; suggestedQuantity?: number; sizes?: BottleSizeOption[]; /** Explicit size label (e.g. "1L") when the customer picked a non-default size. */ size?: string };
export type BottleListItem = BottleChoice & { id: string; size: string; unit: BottleUnit; quantity: string; /** Auto-added from the wizard's suggestions — re-synced when the plan math changes. */ fromSuggestions?: boolean };
const clean = (value: string) => value.trim().replace(/\s+/g, ' ');
const validQuantity = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 9999;
/** A request holds 20 lines: the server rejects more (occasionRequestInput),
 * and the draft and wizard restore keep only 20. Keep in step with
 * MAX_LIST_LINES in occasionListParse.ts. */
export const MAX_BOTTLE_ITEMS = 20;
const MAX_ITEMS = MAX_BOTTLE_ITEMS;

// Volume of a plain size label in ml ('75cl' → 750, '1L' → 1000); pack or
// descriptive labels return null. Mirrors the server's sizeKey normalization.
const labelVolumeMl = (label: string): number | null => {
  const match = String(label || '').trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(ml|cl|l)$/);
  if (!match) return null;
  return Number(match[1]) * { ml: 1, cl: 10, l: 1000 }[match[2] as 'ml' | 'cl' | 'l'];
};

/**
 * The standard bottle format to suggest for a planning list: 75cl (750ml)
 * first, then 1L, then the first listed size. Pack and mini formats are only
 * ever reached through the explicit size expander.
 */
export function preferredBottleSize(sizes: BottleSizeOption[] | undefined): BottleSizeOption | undefined {
  if (!Array.isArray(sizes) || !sizes.length) return undefined;
  const volumes = new Map(sizes.map(size => [size, labelVolumeMl(size.label)] as const));
  for (const target of [750, 1000]) {
    const hit = sizes.find(size => volumes.get(size) === target);
    if (hit) return hit;
  }
  return sizes[0];
}

export function validateBottleList(items: BottleListItem[]): string | undefined {
  if (items.length > MAX_ITEMS) return `Keep the list to ${MAX_ITEMS} different entries.`;
  for (const item of items) {
    if (!clean(item.name) || item.name.length > 120) return 'Enter a bottle name of up to 120 characters.';
    if (!validQuantity(item.quantity)) return 'Each quantity must be a whole number between 1 and 9999.';
    if (item.size.length > 60) return 'Keep each size description to 60 characters.';
    if (!BOTTLE_UNITS.includes(item.unit)) return 'Choose bottles, cans or cases for every entry.';
  }
}

export function addBottle(items: BottleListItem[], choice: BottleChoice): { items: BottleListItem[]; error?: string } {
  const name = clean(choice.name);
  if (!name || name.length > 120) return { items, error: 'Enter a bottle name of up to 120 characters.' };
  const count = choice.suggestedQuantity ?? 1;
  if (!Number.isSafeInteger(count) || count < 1 || count > 9999) return { items, error: 'Choose a whole quantity between 1 and 9999.' };
  const size = choice.size ? clean(choice.size).slice(0, 60) : (preferredBottleSize(choice.sizes)?.label ?? '');
  // Same product + same size = one row; a different size of the same product
  // is deliberately a separate row (packs vs bottles of one format).
  const existing = items.find(item => item.size === size && item.unit === 'bottles' &&
    (choice.productId ? item.productId === choice.productId : !item.productId && clean(item.name).toLowerCase() === name.toLowerCase()));
  if (existing) {
    if (!validQuantity(existing.quantity) || Number(existing.quantity) + count > 9999) return { items, error: 'Check this entry’s quantity before adding more.' };
    return { items: items.map(item => item.id === existing.id ? { ...item, quantity: String(Number(item.quantity) + count) } : item) };
  }
  if (items.length >= MAX_ITEMS) return { items, error: `Keep the list to ${MAX_ITEMS} different entries.` };
  let next = 1; while (items.some(item => item.id === `bottle-${next}`)) next++;
  return { items: [...items, { ...choice, name, id: `bottle-${next}`, size, unit: 'bottles', quantity: String(count) }] };
}

export function describeBottleList(items: BottleListItem[]): string {
  if (!items.length || validateBottleList(items)) return '';
  return 'Bottle list:\n' + items.map(item => `${Number(item.quantity)} ${item.unit} — ${clean(item.name)} — ${clean(item.size) || 'size to confirm'} [${item.productId ? `catalogue: ${item.slug || item.productId}` : 'custom'}]`).join('\n');
}

export function bottleSummary(items: BottleListItem[]): string {
  if (validateBottleList(items)) return 'Check your list quantities.';
  return BOTTLE_UNITS.map(unit => {
    const count = items.filter(item => item.unit === unit).reduce((sum, item) => sum + Number(item.quantity), 0);
    return count ? `${count.toLocaleString('en-NG')} ${unit}` : '';
  }).filter(Boolean).join(' · ') || 'Your bottle list is empty.';
}

const sizeOptionsOf = (item: Record<string, unknown>): BottleSizeOption[] => {
  const raw = Array.isArray(item.sizes) && item.sizes.length
    ? item.sizes
    : (Array.isArray(item.availableAt) ? item.availableAt : []).flatMap((vendor: unknown) =>
        (vendor && typeof vendor === 'object' && Array.isArray((vendor as Record<string, unknown>).sizes))
          ? (vendor as Record<string, unknown>).sizes as unknown[]
          : []);
  return raw.flatMap((value: unknown): BottleSizeOption[] => {
    if (!value || typeof value !== 'object') return [];
    const size = value as Record<string, unknown>;
    const label = typeof size.displayName === 'string' && size.displayName.trim() ? size.displayName.trim()
      : typeof size.size === 'string' && size.size.trim() ? size.size.trim() : '';
    if (!label || label.length > 60) return [];
    const price = (size.pricing && typeof size.pricing === 'object' ? (size.pricing as Record<string, unknown>).websitePrice : undefined);
    return [{ label, ...(typeof price === 'number' && Number.isFinite(price) && price > 0 ? { price } : {}) }];
  }).slice(0, 12);
};

export function publicBottleChoices(payload: unknown, limit = 6): BottleChoice[] {
  if (!payload || typeof payload !== 'object') throw new Error('Invalid search response');
  const result = payload as { success?: boolean; data?: { products?: unknown } };
  if (result.success !== true || !Array.isArray(result.data?.products)) throw new Error('Invalid search response');
  const seen = new Set<string>();
  return result.data.products.flatMap((value: unknown): BottleChoice[] => {
    if (!value || typeof value !== 'object') return [];
    const item = value as Record<string, unknown>, id = item._id ?? item.id;
    if (typeof id !== 'string' || !/^[\w-]{1,80}$/.test(id) || seen.has(id) || typeof item.name !== 'string' || !clean(item.name) || item.name.length > 120 || typeof item.slug !== 'string' || !/^[\w-]+$/.test(item.slug)) return [];
    const imageValues = [item.primaryImage, ...(Array.isArray(item.thumbImage) ? item.thumbImage : []), ...(Array.isArray(item.images) ? item.images : []), item.image];
    const image = imageValues.map(value => typeof value === 'string' ? value : value && typeof value === 'object' && 'url' in value ? (value as { url: unknown }).url : undefined).find((value): value is string => {
      if (typeof value !== 'string' || value.length > 2048) return false;
      if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return true;
      try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; }
    });
    const sizes = sizeOptionsOf(item);
    seen.add(id);
    return [{ productId: id, name: clean(item.name), slug: item.slug, ...(image ? { image } : {}), ...(sizes.length ? { sizes } : {}) }];
  }).slice(0, Math.min(50, Math.max(1, limit)));
}
