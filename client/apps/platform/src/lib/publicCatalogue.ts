// Additional shop categories are advertised only when public inventory confirms offers.
export const INVENTORY_CONFIRMED_CATEGORY_SLUGS = [
  'milk', 'soft-drinks', 'syrup', 'yogurt-drink', 'coffee', 'soda',
  'juice', 'rose-wine', 'sparkling-wine', 'ready-to-drink-cocktails',
  'soju', 'port-wine', 'fortified-wine', 'bitters', 'glassware',
  'decanters-carafes', 'cocktail-mixers', 'gift-sets-hampers',
  'non-alcoholic-alternatives', 'snacks-treats', 'drinkware-flasks', 'tea',
  'water', 'bar-tools-equipment', 'cocktail-serving-accessories', 'functional-drinks',
];

// Primary category slugs that have dedicated metadata in generateMetadata
export const CATEGORY_SLUGS = [
  // `scotch-whisky` intentionally omitted — it's a duplicate of `scotch` (which
  // canonicalizes it), so we don't advertise the phantom URL in the sitemap.
  "scotch", "whisky", "whiskey",
  "wine", "champagne", "red-wine", "white-wine",
  "vodka", "rum", "gin", "tequila", "cognac", "brandy",
  "beer", "cider", "liqueurs", "non-alcoholic", "gift-sets",
  "irish-whiskey", "japanese-whisky", "bourbon", "rye-whiskey", "world-whisky",
  ...INVENTORY_CONFIRMED_CATEGORY_SLUGS,
];

type CatalogueItem = { slug: string; updatedAt?: string };

type CataloguePayload = {
  items?: unknown;
  slugs?: unknown;
  brandCounts?: Record<string, number>;
  categoryCounts?: Record<string, number>;
};

export async function fetchPublicCatalogue(api: string) {
  if (!api) throw new Error('Catalogue API is not configured');
  const categories = encodeURIComponent(CATEGORY_SLUGS.join(','));
  // Use the same URL and Next data cache for the directory and sitemap.
  const response = await fetch(`${api}/api/products/slugs?categories=${categories}`, {
    next: { revalidate: 300 },
  });
  if (!response.ok) throw new Error('Catalogue is temporarily unavailable');
  const payload: CataloguePayload & { data?: CataloguePayload } = await response.json();
  const data = payload?.data ?? payload;
  const rows = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.slugs)
      ? data.slugs.map((slug: unknown) => ({ slug }))
      : null;
  if (!rows) throw new Error('Invalid catalogue response');

  const items = new Map<string, CatalogueItem>();
  for (const row of rows) {
    if (typeof row?.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)) continue;
    if (!items.has(row.slug)) items.set(row.slug, {
      slug: row.slug,
      updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : undefined,
    });
  }
  return {
    items: Array.from(items.values()),
    brandCounts: data.brandCounts ?? null,
    categoryCounts: data.categoryCounts ?? null,
  };
}
