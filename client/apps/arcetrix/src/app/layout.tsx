import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Caveat } from "next/font/google";
import { Providers } from "@/components/providers";
import { getSiteUrl } from "@/lib/site";
import "./globals.css";
import "./site-chrome.css";

// Playful handwritten display face for page headings (tasks/odoo-insights.md, context/theme.md).
const display = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-display", display: "swap" });

const description = "Arcetrix builds Arcetrix Core business management software, operates the DrinksHarbour beverage marketplace, and designs and manages websites for businesses.";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: "Arcetrix | Business software, marketplace and websites",
  description,
  openGraph: {
    type: "website", siteName: "Arcetrix",
    // Masked Core capture (provenance: context/site-structure.md). The retired copper-knot
    // poster /art/arcetrix-sculpture.webp is unused — context/hero-design.md "Leftovers".
    images: [{
      url: "/core/screenshots/pos.png",
      width: 1440,
      height: 810,
      alt: "Arcetrix Core point-of-sale dashboard with sample data",
    }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={display.variable}><body>
    <a className="skip" href="#main">Skip to content</a>
    <Providers>{children}</Providers>
  </body></html>;
}
