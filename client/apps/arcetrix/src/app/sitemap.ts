import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

// Every public, indexable route. /checkout/ and /checkout/return/ are noindex and stay out.
// lastModified = date of the last content/SEO pass (tasks/global-positioning-and-pricing.md);
// bump it when a page's copy changes materially.
const LAST_CONTENT_UPDATE = new Date("2026-12-19");

const publicRoutes: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/core/", priority: 0.9, changeFrequency: "weekly" },
  { path: "/pricing/", priority: 0.9, changeFrequency: "monthly" },
  { path: "/core/apps/", priority: 0.8, changeFrequency: "monthly" },
  { path: "/core/features/sell/", priority: 0.7, changeFrequency: "monthly" },
  { path: "/core/features/stock/", priority: 0.7, changeFrequency: "monthly" },
  { path: "/core/features/money/", priority: 0.7, changeFrequency: "monthly" },
  { path: "/core/features/people/", priority: 0.7, changeFrequency: "monthly" },
  { path: "/solutions/", priority: 0.8, changeFrequency: "monthly" },
  { path: "/websites/", priority: 0.8, changeFrequency: "monthly" },
  { path: "/drinksharbour/", priority: 0.6, changeFrequency: "monthly" },
  { path: "/about/", priority: 0.5, changeFrequency: "monthly" },
  { path: "/contact/", priority: 0.6, changeFrequency: "monthly" },
  { path: "/support/", priority: 0.4, changeFrequency: "monthly" },
  { path: "/privacy/", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms/", priority: 0.2, changeFrequency: "yearly" },
  { path: "/payments-policy/", priority: 0.2, changeFrequency: "yearly" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return publicRoutes.map(({ path, priority, changeFrequency }) => ({
    url: new URL(path, getSiteUrl()).href, lastModified: LAST_CONTENT_UPDATE, changeFrequency, priority,
  }));
}
