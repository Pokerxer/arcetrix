import { redirect } from 'next/navigation';
import ShopClient from '../shop/ShopClient';
import {
  buildShopSearchParams,
  parseProductsResponse,
  parseShopPage,
  SHOP_PAGE_SIZE,
} from '../shop/searchQuery';
import { fetchInitialRecommendations } from '@/components/Shop/recommendations';
import { canonicalizeSearchParams } from './searchResultParams';
import { withServerMarket } from '@/lib/market/server';

// The /search-result page hosts the shop experience itself (banner carousel,
// off-canvas filter sidebar, sort header, grid, pagination) by rendering the
// same ShopClient the /shop route uses. Search results are a shop view with
// ?search= set — one browse/search implementation, never a drifting second one.
//
// Legacy /search-result links (modal search "View all", bookmarks) still use
// ?query=; the server canonicalizes them to ?search= with a single redirect.

const EMPTY_HERO_SEED = null;

async function fetchInitialProducts(params: Record<string, string>, serverPaged: boolean) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
  if (!API_URL) return { ...parseProductsResponse(null), confirmedTotalPages: undefined, confirmedTotal: undefined };
  try {
    const sp = new URLSearchParams(
      Object.entries(params).filter(([, v]) => typeof v === 'string') as [string, string][],
    );
    const page = serverPaged ? parseShopPage(params.page) : 1;
    const query = buildShopSearchParams(sp, serverPaged ? { limit: SHOP_PAGE_SIZE, page } : {}).toString();
    const res = await fetch(`${API_URL}/api/products/search?${query}`, await withServerMarket({ cache: 'no-store' }));
    if (!res.ok) {
      return { ...parseProductsResponse(null), confirmedTotalPages: undefined, confirmedTotal: undefined };
    }
    const payload = await res.json();
    const totalPages = payload?.success === true ? payload.data?.pagination?.totalPages : undefined;
    const total = payload?.success === true ? payload.data?.pagination?.totalResults : undefined;
    return {
      ...parseProductsResponse(payload),
      confirmedTotalPages: Number.isInteger(totalPages) && totalPages >= 0 ? totalPages : undefined,
      confirmedTotal: Number.isInteger(total) && total >= 0 ? total : undefined,
    };
  } catch {
    return { ...parseProductsResponse(null), confirmedTotalPages: undefined, confirmedTotal: undefined };
  }
}

export default async function SearchResultPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const raw = await searchParams;

  // ?query= (legacy alias) → ?search= (shop vocabulary), preserving other params.
  const { redirect: canonicalUrl, params } = canonicalizeSearchParams(raw);
  if (canonicalUrl) redirect(canonicalUrl);

  // Same rule as /shop: every view except the deals tabs is server-paginated.
  const serverPaged = params.sale !== 'true';

  const [initial, initialRecommended] = await Promise.all([
    fetchInitialProducts(params, serverPaged),
    fetchInitialRecommendations(12, undefined, await withServerMarket({ next: { revalidate: 300 } })),
  ]);

  const searchLabel = params.search?.trim();
  const heroSeed = searchLabel
    ? { label: searchLabel, description: `Drinks matching “${searchLabel}” — compare seller offers.` }
    : EMPTY_HERO_SEED;

  return (
    <ShopClient
      initialProducts={initial.products}
      initialTotal={initial.confirmedTotal ?? initial.total}
      initialTotalPages={initial.confirmedTotalPages ?? initial.totalPages}
      initialPage={serverPaged ? parseShopPage(params.page) : 1}
      initialFacetCounts={initial.facetCounts}
      serverPaged={serverPaged}
      initialRecommended={initialRecommended}
      heroSeed={heroSeed}
    />
  );
}
