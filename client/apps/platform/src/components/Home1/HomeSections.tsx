import React, { cache } from "react";
import nextDynamic from "next/dynamic";
import { withServerMarket } from '@/lib/market/server';
import { HOME_TITLE, HOME_DESCRIPTION } from "@/app/home-seo";
import LazySection from "@/components/UI/LazySection";
import { fetchInitialRecommendations } from "@/components/Shop/recommendations";
import { buildProductItemList } from "@/lib/product-jsonld";
import { jsonLdHtml } from "@/lib/jsonld";
import WelcomeBackIntro from "@/components/Home1/WelcomeBackIntro";
import { getHomeSaleProducts } from "@/components/Home1/home-server-data";


// Below-fold sections: dynamically imported to reduce initial JS bundle
const FeaturedDeals = nextDynamic(() => import("@/components/Home1/FeaturedDeals"));
const FeaturedProducts = nextDynamic(
  () => import("@/components/Home1/FeaturedProducts")
);
const Benefit = nextDynamic(() => import("@/components/Home1/Benefit"));
const PlacementBanner = nextDynamic(
  () => import("@/components/Banner/PlacementBanner")
);
const RecommendedForYou = nextDynamic(
  () => import("@/components/Shop/RecommendedForYou")
);
const BlogSection = nextDynamic(() => import("@/components/Home1/BlogSection"), {
  loading: () => null,
});

// Server-side fetch of the "Hot Deals" products so the cards + /product links
// are present in the raw HTML for crawlers. Mirrors FeaturedDeals' own client
// fetch and response parsing. `sortBy=discount` surfaces products with an active
// promotion first (the deal cards render their discount badge + strike price),
// then backfills with the rest of the catalog so the grid never looks empty.
async function fetchFeaturedDeals(limit = 12): Promise<any[]> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
  if (!API_URL) return [];
  try {
    const res = await fetch(`${API_URL}/api/products?sortBy=discount&limit=${limit}`, await withServerMarket({
      next: { revalidate: 300 },
    }));
    if (!res.ok) return [];
    const data = await res.json();
    if (data?.success && data?.data?.products) return data.data.products;
    if (Array.isArray(data?.products)) return data.products;
    if (Array.isArray(data)) return data;
    return [];
  } catch {
    return [];
  }
}

// Server-side fetch of admin-curated featured products so the cards + /product
// links ship in the raw HTML. Only products explicitly flagged isFeatured are
// shown; if none are flagged the section renders nothing.
async function fetchFeaturedProducts(limit = 8): Promise<any[]> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
  if (!API_URL) return [];
  const parse = (data: any): any[] => {
    if (data?.success && data?.data?.products) return data.data.products;
    if (Array.isArray(data?.products)) return data.products;
    if (Array.isArray(data)) return data;
    return [];
  };
  try {
    const res = await fetch(
      `${API_URL}/api/products?isFeatured=true&limit=${limit}`,
      // Short revalidate so newly-flagged featured products appear quickly.
      await withServerMarket({ next: { revalidate: 30 } })
    );
    return res.ok ? parse(await res.json()) : [];
  } catch {
    return [];
  }
}

// Admin-flagged homepage shelves on Featured Products ("Staff picks" via
// isStaffPick, "Gift-ready" via isGiftReady). Empty on any failure, which
// simply hides that tab.
async function fetchFlaggedShelf(flag: "isStaffPick" | "isGiftReady", limit = 8): Promise<any[]> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
  if (!API_URL) return [];
  try {
    const res = await fetch(`${API_URL}/api/products?${flag}=true&limit=${limit}`, await withServerMarket({ next: { revalidate: 30 } }));
    if (!res.ok) return [];
    const data = await res.json();
    const products = data?.data?.products ?? data?.products ?? (Array.isArray(data) ? data : []);
    // Defence in depth: an API that ignored the filter must not fill the shelf.
    return Array.isArray(products) ? products.filter((p: any) => p?.[flag] === true) : [];
  } catch {
    return [];
  }
}

// Server-side fetch of the latest blog posts for the homepage "From the Blog"
// section. Reuses the same API + Post shape as the /blog pages. Returns an
// empty array on any failure so the section renders nothing rather than error.
async function fetchHomepageBlogPosts(limit = 6): Promise<any[]> {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
  if (!API_URL) return [];
  try {
    const res = await fetch(`${API_URL}/api/blog?limit=${limit}`, {
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.posts) ? data.posts : [];
  } catch {
    return [];
  }
}

// Per-request memos: the marketplace homepage renders these sections from
// separate Suspense boundaries, and each request must hit the API only once.
const getFeaturedDeals = cache(() => fetchFeaturedDeals(12));
const getRecommended = cache(async () => fetchInitialRecommendations(12, undefined, await withServerMarket({ next: { revalidate: 300 } })));

const productId = (product: any) => String(product?._id || product?.id || "");

// Deals that are not flash-sale offers (those live in the sale section).
function withoutFlashOffers(products: any[]) {
  return products.filter((product: any) =>
    !(product.availableAt || []).some((offer: any) => offer.saleType === "flash_sale" && offer.isOnSale)
  );
}

// Marketplace "More deals": the deal list minus anything the sale section above
// already shows. A failed sale request simply removes nothing.
const getMoreDeals = cache(async () => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const [deals, sale] = await Promise.all([
    getFeaturedDeals(),
    apiUrl ? getHomeSaleProducts(apiUrl).catch(() => []) : Promise.resolve([]),
  ]);
  const shown = new Set(sale.map(productId).filter(Boolean));
  return withoutFlashOffers(deals).filter((product: any) => !shown.has(productId(product)));
});

/**
 * Marketplace only: "Recommended For You" moved near the top, led by the
 * "Welcome back" greeting and cart reminder (client-only, after mount).
 */
export async function HomeWelcomeBack() {
  const recommended = await getRecommended();
  return <RecommendedForYou maxItems={12} initialProducts={recommended} intro={<WelcomeBackIntro />} />;
}

/**
 * Marketplace only: Hot Deals merged under the sale section as one block.
 * An empty seed renders nothing — FeaturedDeals would otherwise refetch the
 * undeduplicated list on the client.
 */
export async function HomeHotDeals() {
  const deals = await getMoreDeals();
  if (deals.length === 0) return null;
  return (
    <section className="relative -mt-3 rounded-t-2xl bg-white py-4">
      <div className="container mx-auto px-3">
        <FeaturedDeals
          title="More deals"
          subtitle="More offers and popular bottles"
          limit={12}
          initialProducts={deals}
        />
      </div>
    </section>
  );
}

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://www.drinksharbour.com";

// Ties the homepage to the site-wide Organization/WebSite nodes declared in the
// root layout, and points at the product list below as the page's main entity.
function buildHomeWebPageJsonLd(hasItemList: boolean) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${BASE_URL}/#webpage`,
    url: `${BASE_URL}/`,
    name: HOME_TITLE,
    description: HOME_DESCRIPTION,
    isPartOf: { "@id": `${BASE_URL}/#website` },
    about: { "@id": `${BASE_URL}/#organization` },
    primaryImageOfPage: { "@type": "ImageObject", url: `${BASE_URL}/og-default.jpg` },
    inLanguage: "en-NG",
    ...(hasItemList ? { mainEntity: { "@id": `${BASE_URL}/#product-list` } } : {}),
  };
}

/**
 * `marketplace` (main domain): Hot Deals and Recommended render higher up the
 * page (HomeHotDeals / HomeWelcomeBack). Tenant subdomains keep today's order.
 */
export default async function HomeSections({ marketplace = false }: { marketplace?: boolean } = {}) {
  // Fetch the SEO-critical product sections on the server, in parallel.
  const [featuredDeals, recommended, featured, blogPosts, moreDeals, staffPicks, giftReady] = await Promise.all([
    getFeaturedDeals(),
    marketplace ? Promise.resolve([]) : getRecommended(),
    fetchFeaturedProducts(8),
    fetchHomepageBlogPosts(6),
    marketplace ? getMoreDeals() : Promise.resolve([]),
    fetchFlaggedShelf("isStaffPick"),
    fetchFlaggedShelf("isGiftReady"),
  ]);

  // Product markup for the two grids that are guaranteed to render exactly what
  // the server seeded (both skip their initial client fetch when given
  // initialProducts). "Recommended For You" is deliberately left out: it swaps
  // in personalised products for signed-in users, so marking up the anonymous
  // seed would describe something a visitor may not see — the mismatch Google's
  // structured-data policy is about.
  const productListJsonLd = buildProductItemList({
    id: `${BASE_URL}/#product-list`,
    name: "Featured drinks at DrinksHarbour",
    // Marketplace marks up the deduplicated "More deals" it actually renders.
    products: [...(marketplace ? moreDeals : featuredDeals), ...featured],
  });
  const webPageJsonLd = buildHomeWebPageJsonLd(Boolean(productListJsonLd));
  const regularDeals = withoutFlashOffers(featuredDeals);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(webPageJsonLd) }}
      />
      {productListJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdHtml(productListJsonLd) }}
        />
      )}
        {/* Hot Deals — server-seeded so the grid ships in the raw HTML.
            Marketplace renders it under the sale section instead. */}
        {!marketplace && <section className="py-4 bg-white">
          <div className="container mx-auto px-3">
            <FeaturedDeals
              title="Hot Deals"
              subtitle="Limited time offers - Grab them fast!"
              limit={12}
              initialProducts={regularDeals}
            />
          </div>
        </section>}

        {/* Featured Products — admin-curated, server-seeded (bestseller fallback) */}
        <section className="py-4 bg-white">
          <div className="container mx-auto px-3">
        <FeaturedProducts limit={8} initialProducts={featured} staffPicks={staffPicks} giftReady={giftReady} />
          </div>
        </section>

        {/* Home Secondary — admin-managed promotional strip */}
        <LazySection rootMargin="300px">
          <PlacementBanner
            placement="home_secondary"
            variant="hero"
            limit={1}
            className="container mx-auto px-3 py-4"
          />
        </LazySection>

        {/* Benefits */}
        <LazySection rootMargin="200px">
          <Benefit className="py-8" />
        </LazySection>

        {/* Blog — latest articles + category filter, server-seeded */}
        {blogPosts.length > 0 && (
          <BlogSection posts={blogPosts} showBottles={marketplace} />
        )}

        {/* Personalized Recommendations — server-seeded (trending) */}
        {!marketplace && <RecommendedForYou maxItems={12} initialProducts={recommended} />}
    </>
  );
}
