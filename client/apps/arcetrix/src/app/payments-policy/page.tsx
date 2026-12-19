import type { Metadata } from "next";
import Link from "next/link";
import PolicyPage from "@/components/policy/PolicyPage";
import { mailto } from "@/components/site-chrome";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Payments and refunds | Arcetrix",
  description: "How Arcetrix website deposits, project balances, cancellations, refund requests and billing support work, for naira checkout and US dollar invoices.",
  path: "/payments-policy/",
});

export default function PaymentsPolicyPage() {
  return <PolicyPage title="Payments and refunds" intro="How we take website deposits and handle questions about charges, cancellations and refunds." sections={[
    { id: "deposit", title: "Website project deposits", body: <>
      <p>For a fixed package, the deposit is 50% of the build fee. Confirm your written project scope before paying. Checkout shows the package, full build price, deposit, build balance and monthly care charge.</p>
      <p>The build balance is invoiced at approval before launch. Monthly care is billed separately starting at launch. The online deposit checkout is available for Nigeria pricing and makes a single payment in Nigerian naira; the naira amount is what you pay. Businesses outside Nigeria see international prices in US dollars and pay against an invoice from Arcetrix. Confirm any custom work, third-party charges and applicable taxes in your written quote before paying.</p>
    </> },
    { id: "confirmation", title: "Payment confirmation", body: <>
      <p>Kora collects payment on its hosted page. Keep your Arcetrix reference so you can <Link href="/checkout/return/">check payment status</Link>. We apply the deposit to the project after Kora verifies the reference, currency and amount.</p>
      <p>Contact Arcetrix before paying again if your bank shows a debit and the payment stays pending or unsuccessful.</p>
    </> },
    { id: "refunds", title: "Cancellations and refund requests", body: <>
      <p><a href={mailto("Arcetrix payment or refund request")}>Email Arcetrix</a> with the payment reference, your business name and the reason for the request. We review duplicate payments, project cancellations and requests under your written agreement and any applicable consumer rights.</p>
      <p>We’ll explain any proposed deduction and the refund amount before processing an approved refund. The payment provider and your bank control when funds appear after processing.</p>
    </> },
    { id: "other-services", title: "Core and DrinksHarbour billing", body: <>
      <p>Manage Arcetrix Core plan payments and renewals in the Core workspace. For a DrinksHarbour marketplace order or charge, contact <a href="https://www.drinksharbour.com/contact/">DrinksHarbour support</a> with the marketplace order number.</p>
    </> },
  ]} />;
}
