import React, { Suspense } from "react";
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { publicVenueGet } from '@/lib/venue/server';
import { resolveTenant } from '@/lib/tenant';
import { homeMetadata } from "./home-seo";
import MarketplaceIntro from "@/components/Home1/MarketplaceIntro";
import HomeCategoryChips from "@/components/Home1/HomeCategoryChips";
import HomeHero from "@/components/Banner/HomeHero";
import HomeCategoryDrawer from "@/components/Home1/HomeCategoryDrawer";
import HomeFlashSale from "@/components/Home1/HomeFlashSale";
import HomeSections, { HomeHotDeals, HomeWelcomeBack } from "@/components/Home1/HomeSections";
import CommerceDiscovery from '@/components/CommerceGuides/CommerceDiscovery';
import OccasionHomeLinks from '@/components/Occasions/OccasionHomeLinks';
import HomeTrustRow from '@/components/Home1/HomeTrustRow';
import HomeTasteHelp from '@/components/Home1/HomeTasteHelp';

export const metadata = homeMetadata;
// Tenant resolution reads request headers, so this route remains dynamic.
export const dynamic = "force-dynamic";

export default async function Home() {
  const slug = (await headers()).get('x-tenant-slug');
  if (process.env.VENUE_EXPERIENCE_ENABLED === 'true') {
    if (slug) {
      const published = await publicVenueGet<{ items: unknown[] }>(`/${encodeURIComponent(slug)}?limit=1`);
      if (published.items.length) redirect(`/venues/${encodeURIComponent(slug)}`);
      const { tenant } = await resolveTenant();
      if (!tenant) notFound();
      // Existing retail tenants keep their storefront while venue publication is independent.
    }
  }
  return (
    <div className="bg-gray-100 min-h-screen">
      <HomeCategoryDrawer />
      <div className="min-w-0">
        <h1 className="sr-only">Buy Drinks Online in Nigeria</h1>
        <Suspense fallback={<div className="w-full aspect-[2/1] min-h-[280px] max-h-[80vh] bg-[#1A1A2E]" role="status" aria-label="Loading promotions" />}>
          <HomeHero />
        </Suspense>
        {/* Audit item 4: shopping categories visible directly under the intro
            banner — before any trust strip or product rail. */}
        <Suspense fallback={
          <div className="bg-white border-b border-gray-100" role="status" aria-label="Loading categories">
            <div className="container mx-auto px-3 py-3">
              <div className="grid grid-cols-4 gap-2" aria-hidden="true">
                {Array.from({ length: 4 }, (_, index) => (
                  <div key={index} className="flex flex-col items-center gap-1.5 rounded-2xl border border-gray-100 bg-white px-1 py-2.5 shadow-sm">
                    <div className="h-10 w-10 rounded-full bg-gray-100 motion-safe:animate-pulse" />
                    <div className="h-3 w-12 rounded bg-gray-100 motion-safe:animate-pulse" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        }>
          <HomeCategoryChips />
        </Suspense>
        {!slug && <HomeTrustRow />}
        {/* Marketplace: Recommended For You near the top as "Welcome back". */}
        {!slug && <Suspense fallback={null}><HomeWelcomeBack /></Suspense>}
        <div className="sr-only"><MarketplaceIntro /></div>
        <Suspense fallback={
          <section className="bg-gradient-to-r from-red-500 via-orange-500 to-red-500 py-5 text-white" role="status" aria-label="Loading sale offers">
            <div className="container mx-auto px-4">
              <h2 className="text-xl font-bold">On Sale Now</h2>
              <p className="text-sm mt-1">Loading current offers…</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mt-4" aria-hidden="true">
                {Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-square rounded-2xl bg-white/20 motion-safe:animate-pulse" />)}
              </div>
            </div>
          </section>
        }><HomeFlashSale /></Suspense>
        {/* Marketplace: Hot Deals continue the sale section (deduplicated). */}
        {!slug && <Suspense fallback={null}><HomeHotDeals /></Suspense>}
        {/* Product cards and their matching structured data still render on the
            server, while the hero can stream before these requests finish. */}
        <Suspense fallback={<div className="min-h-[400px] bg-white" role="status" aria-label="Loading drinks" />}>
          <HomeSections marketplace={!slug} />
        </Suspense>
        {/* Audit item 12: the shopping story runs first (hero → categories →
            trust → rails → sale → deals → catalog). Secondary features keep
            their sections but sit below it — occasions/gifting, the AI taste
            helper, then the discovery links. Components unchanged. */}
        {!slug && <OccasionHomeLinks />}
        {!slug && <HomeTasteHelp />}
        <CommerceDiscovery />
      </div>
      <div className="h-[60px] lg:hidden" />
    </div>
  );
}
