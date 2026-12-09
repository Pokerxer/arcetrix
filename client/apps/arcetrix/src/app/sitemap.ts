import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";

const publicRoutes = [
  "/", "/core/", "/core/apps/", "/core/features/sell/", "/core/features/stock/", "/core/features/money/", "/core/features/people/", "/drinksharbour/", "/websites/", "/solutions/", "/pricing/", "/about/",
  "/contact/", "/support/", "/privacy/", "/terms/", "/payments-policy/",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return publicRoutes.map((path) => ({ url: new URL(path, getSiteUrl()).href }));
}
