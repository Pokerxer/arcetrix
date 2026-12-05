import type { Metadata } from "next";
import CorePage from "@/components/CorePage";
import { OFFERINGS } from "@/content/offerings";

// /core uses its own product page (ported from the storefront /erm page), not the
// shared OfferingPage template. See context/site-structure.md.
const offering = OFFERINGS.core;

export const metadata: Metadata = {
  title: offering.metaTitle,
  description: offering.metaDescription,
  alternates: { canonical: "/core/" },
};

export default function Page() {
  return <CorePage />;
}
