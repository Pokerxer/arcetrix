import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Caveat } from "next/font/google";
import { Providers } from "@/components/providers";
import { getSiteUrl } from "@/lib/site";
import { DEFAULT_SOCIAL_IMAGE, jsonLdHtml, organizationJsonLd } from "@/lib/seo";
import { REGION_BOOT_SCRIPT } from "@/components/region/region";
import "./globals.css";
import "./site-chrome.css";

// Handwritten accent for short phrases (tasks/odoo-insights.md, context/theme.md).
const display = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-display", display: "swap" });

// Global positioning (tasks/global-positioning-and-pricing.md): businesses anywhere, not Nigeria-only.
const description = "Arcetrix makes Arcetrix Core, POS, inventory and accounting software for retailers, wholesalers and restaurants worldwide, and designs managed websites.";

// Title template: not added. Every public page sets a full title through pageMetadata()
// (src/lib/seo.ts), and the checkout pages (out of scope for SEO edits) already end in
// "| Arcetrix", so a "%s | Arcetrix" template would double their suffix.
export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: "Arcetrix | POS, Inventory & Business Software, Websites",
  description,
  openGraph: { type: "website", siteName: "Arcetrix", images: [DEFAULT_SOCIAL_IMAGE] },
  twitter: { card: "summary_large_image", images: [DEFAULT_SOCIAL_IMAGE] },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={display.variable} data-region="international" suppressHydrationWarning><body>
    {/* Applies the saved/local price region before paint (tasks/global-positioning-and-pricing.md). */}
    <script dangerouslySetInnerHTML={{ __html: REGION_BOOT_SCRIPT }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(organizationJsonLd()) }} />
    <a className="skip" href="#main">Skip to content</a>
    <Providers>{children}</Providers>
  </body></html>;
}
