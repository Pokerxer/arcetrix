import type { Metadata } from "next";
import CorePage from "@/components/CorePage";
import { OFFERINGS } from "@/content/offerings";
import { CORE_FAQS } from "@/content/core";
import { coreSoftwareJsonLd, faqJsonLd, jsonLdHtml, pageMetadata } from "@/lib/seo";

// /core uses its own product page (ported from the storefront /erm page), not the
// shared OfferingPage template. See context/site-structure.md.
const offering = OFFERINGS.core;

export const metadata: Metadata = pageMetadata({ title: offering.metaTitle, description: offering.metaDescription, path: "/core/" });

export default function Page() {
  // SoftwareApplication (USD + Nigeria NGN offers) and FAQPage from the visible CoreFaq list.
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml([coreSoftwareJsonLd(), faqJsonLd(CORE_FAQS)]) }} />
    <CorePage />
  </>;
}
