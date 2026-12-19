import type { Metadata } from "next";
import { CONTACT_EMAIL, WHATSAPP_DISPLAY } from "@/components/site-chrome";
import { CORE_PLANS } from "@/content/core";
import { CORE_PRICES_USD } from "@/content/international-pricing";
import { getSiteUrl } from "@/lib/site";

/**
 * Shared SEO helpers (tasks/global-positioning-and-pricing.md, "SEO changes (agency-seo)").
 * Metadata objects merge shallowly in Next, so a page that sets openGraph loses the
 * layout's; every public page builds its full set here instead.
 * Structured data restates src/content/*.ts only: no ratings, reviews or invented facts.
 */

/** Masked Core capture (provenance: context/site-structure.md). */
export const DEFAULT_SOCIAL_IMAGE = {
  url: "/core/screenshots/pos.png",
  width: 1440,
  height: 810,
  alt: "Arcetrix Core point-of-sale dashboard with sample data",
};

type PageMeta = {
  /** Full document title (rendered as-is; aim for 60 characters or fewer). */
  title: string;
  /** Aim for roughly 140–160 characters. */
  description: string;
  /** Canonical path with trailing slash, e.g. "/pricing/". */
  path: string;
  socialTitle?: string;
  socialDescription?: string;
};

export function pageMetadata({ title, description, path, socialTitle, socialDescription }: PageMeta): Metadata {
  const social = { title: socialTitle ?? title, description: socialDescription ?? description, images: [DEFAULT_SOCIAL_IMAGE] };
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "Arcetrix", url: path, ...social },
    twitter: { card: "summary_large_image", ...social },
  };
}

/** Serialise JSON-LD for a <script type="application/ld+json"> (escapes "<"). */
export function jsonLdHtml(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

const site = () => getSiteUrl().origin;
export const organizationId = () => `${site()}/#organization`;

/** Organization + WebSite — rendered once by the root layout. */
export function organizationJsonLd() {
  const origin = site();
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization", "@id": organizationId(), name: "Arcetrix", url: `${origin}/`,
        // src/app/icon.svg is the only logo file in the app; Next serves it at /icon.svg.
        logo: `${origin}/icon.svg`, email: CONTACT_EMAIL,
        contactPoint: [{
          "@type": "ContactPoint", contactType: "sales", email: CONTACT_EMAIL,
          telephone: WHATSAPP_DISPLAY.replace(/\s/g, ""), availableLanguage: "en",
        }],
        brand: [{ "@type": "Brand", name: "Arcetrix Core" }, { "@type": "Brand", name: "DrinksHarbour" }],
      },
      { "@type": "WebSite", "@id": `${origin}/#website`, url: `${origin}/`, name: "Arcetrix", publisher: { "@id": organizationId() }, inLanguage: "en" },
    ],
  };
}

const monthly = (price: number, priceCurrency: string) => ({
  "@type": "UnitPriceSpecification", price, priceCurrency, billingDuration: "P1M", unitText: "month",
});

/**
 * Arcetrix Core as a SoftwareApplication. Default offer = international USD list prices
 * (CORE_PRICES_USD, "By quote" plans skipped); a second AggregateOffer carries the naira
 * book (CORE_PLANS) restricted to Nigeria via eligibleRegion.
 */
export function coreSoftwareJsonLd() {
  const origin = site();
  const usd = Object.entries(CORE_PRICES_USD).flatMap(([name, price]) => (price === null ? [] : [{ name, price }]));
  const ngn = CORE_PLANS.flatMap((p) => (p.priceMonthly === null ? [] : [{ name: p.name, price: p.priceMonthly }]));
  const aggregate = (plans: { name: string; price: number }[], priceCurrency: string, extra: Record<string, unknown> = {}) => ({
    "@type": "AggregateOffer", priceCurrency, url: `${origin}/pricing/#core`, offerCount: plans.length,
    lowPrice: Math.min(...plans.map((p) => p.price)), highPrice: Math.max(...plans.map((p) => p.price)), ...extra,
    offers: plans.map((p) => ({ "@type": "Offer", name: `Arcetrix Core ${p.name}`, price: p.price, priceCurrency, priceSpecification: monthly(p.price, priceCurrency), ...extra })),
  });
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication", "@id": `${origin}/core/#software`, name: "Arcetrix Core", url: `${origin}/core/`,
    applicationCategory: "BusinessApplication", applicationSubCategory: "Point of sale, inventory and accounting software",
    operatingSystem: "Web", publisher: { "@id": organizationId() }, screenshot: `${origin}${DEFAULT_SOCIAL_IMAGE.url}`,
    description: "Business management software for point of sale, inventory, warehouses, purchasing, invoicing, accounting and staff.",
    featureList: ["Point of sale", "Inventory management", "Warehouses and stock transfers", "Purchasing", "Invoicing and payments", "Accounting and tax", "Financial reports", "Staff, attendance and appraisals"],
    offers: [aggregate(usd, "USD"), aggregate(ngn, "NGN", { eligibleRegion: { "@type": "Country", name: "NG" } })],
  };
}

/** FAQPage from question/answer pairs that are rendered visibly on the same page. */
export function faqJsonLd(items: readonly { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
}
