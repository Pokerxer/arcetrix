import type { Metadata } from "next";
import Link from "next/link";
import PolicyPage from "@/components/policy/PolicyPage";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Terms of use | Arcetrix",
  description: "Terms for using the Arcetrix website, choosing an offering, agreeing the scope of website work, and how Core and DrinksHarbour terms apply separately.",
  path: "/terms/",
});

export default function TermsPage() {
  return <PolicyPage title="Terms of use" intro="These terms explain how to use the Arcetrix company website and how its offers relate to your service agreement." sections={[
    { id: "site-use", title: "Using the company website", body: <>
      <p>You can use this site to learn about Arcetrix services, request information and arrange a website project. Provide accurate details when making an enquiry or paying a deposit, and use only payment methods you’re authorized to use.</p>
    </> },
    { id: "service-agreements", title: "Website service agreements", body: <>
      <p>Before paying a website deposit, confirm the deliverables, timeline, customer responsibilities and any third-party costs with Arcetrix in writing. The parties record project milestones, revisions, handover, care and ownership terms in that written scope.</p>
      <p>A verified deposit is applied to the agreed website build fee. <Link href="/payments-policy/">Read how deposits, invoices and cancellations work</Link>.</p>
    </> },
    { id: "separate-services", title: "Core and DrinksHarbour", body: <>
      <p>Arcetrix Core trials, subscriptions and renewals follow the terms provided during Core onboarding and billing. DrinksHarbour marketplace purchases follow the terms shown on the marketplace at checkout.</p>
      <p>When a third-party provider processes a payment or communication, its service terms also apply to that interaction.</p>
    </> },
    { id: "project-content", title: "Project materials and access", body: <>
      <p>Share materials you have the right to use in your project. Arcetrix and the customer agree on access to accounts and project materials, license responsibilities and handover in the project scope. Share account access only through the method agreed for the project.</p>
    </> },
    { id: "questions", title: "Questions and concerns", body: <>
      <p>Contact <Link href="/support/">Arcetrix support</Link> with the relevant service, agreement or payment reference. Where consumer rights apply, they continue to apply to the service and this agreement.</p>
    </> },
  ]} />;
}
