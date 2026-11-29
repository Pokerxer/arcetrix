// URL contract for /search-result: the page hosts the shop experience
// (../shop/ShopClient), so the URL vocabulary is shop's (search, category,
// subcategory, brand, origin, flavor, sort, price/ABV bounds, sale, page).
// Legacy /search-result links used `?query=`; that stays a supported alias
// via a canonicalizing redirect.

export interface CanonicalResult {
  /** When set, the server page must redirect here before rendering. */
  redirect?: string;
  /** Effective params to render with (never contains `query`). */
  params: Record<string, string>;
}

/**
 * Map legacy `?query=` onto shop's `?search=`. If both are present, `search`
 * wins and `query` is dropped. All other params pass through untouched.
 */
export function canonicalizeSearchParams(
  params: Record<string, string>,
): CanonicalResult {
  const query = typeof params.query === 'string' ? params.query.trim() : '';
  const search = typeof params.search === 'string' ? params.search.trim() : '';
  if (!query || (search && search === query)) {
    const rest = { ...params };
    delete rest.query;
    return { params: rest };
  }
  const target = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key !== 'query' && key !== 'search' && value) target.set(key, value);
  }
  target.set('search', search || query);
  return { redirect: `/search-result?${target.toString()}`, params: {} };
}
