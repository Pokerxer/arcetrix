import type { Metadata } from "next";
import Link from "next/link";
import PolicyPage from "@/components/policy/PolicyPage";
import { mailto } from "@/components/site-chrome";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Privacy notice | Arcetrix",
  description: "How the Arcetrix website handles enquiries, website deposits, browser storage and privacy requests, and how to ask for access, correction or deletion.",
  path: "/privacy/",
});

export default function PrivacyPage() {
  return <PolicyPage title="Privacy notice" intro="This notice covers enquiries and website deposits made through the Arcetrix company website." sections={[
    { id: "information", title: "Information we receive", body: <>
      <p>Arcetrix receives the contact and project details you choose to send by email or WhatsApp. For website deposits, we record your name, business, email, selected package, quoted fees, payment reference, payment status and the checkout terms you accepted.</p>
      <p>Kora collects payment details on its hosted page. Arcetrix uses the payment reference, currency, amount and status it receives to match the transaction to your project.</p>
    </> },
    { id: "processing", title: "Why we use it", body: <>
      <p>We use your information to answer enquiries and take steps you request before a service agreement, administer that agreement and reconcile payments. We may also use relevant records to meet legal obligations, resolve disputes, maintain service security and prevent duplicate payments.</p>
      <p>The site uses session storage to remember the pending payment attempt in your browser tab. This helps you return to the same payment instead of opening a new one.</p>
    </> },
    { id: "sharing", title: "Services that receive information", body: <>
      <p>Kora receives the name and email used at checkout and details needed to process the payment. Our hosting and database providers process records to operate the site. When you choose email or WhatsApp, the service you use processes your message under its own terms.</p>
      <p>DrinksHarbour, Arcetrix Core workspaces and client-branded websites may provide their own notices for activity on those services.</p>
    </> },
    { id: "retention", title: "How long we keep records", body: <>
      <p>We retain information while we need it to answer an enquiry, deliver a project, reconcile a payment, handle a dispute or meet applicable accounting and recordkeeping obligations. Retention depends on the record and the purpose for which we need it.</p>
    </> },
    { id: "your-choices", title: "Privacy requests", body: <>
      <p><a href={mailto("Arcetrix privacy request")}>Email Arcetrix about privacy</a> to ask for access to, correction of, or deletion of your information, or to exercise other applicable data rights. We may verify your identity and retain records required by law.</p>
      <p>You can also contact the <a href="https://ndpc.gov.ng/">Nigeria Data Protection Commission</a>. For service and payment enquiries, visit <Link href="/support/">support</Link>.</p>
    </> },
  ]} />;
}
