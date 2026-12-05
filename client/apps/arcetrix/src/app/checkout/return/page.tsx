import type { Metadata } from "next";
import CheckoutFrame from "@/components/checkout/CheckoutFrame";
import PaymentStatus from "@/components/checkout/PaymentStatus";

export const metadata: Metadata = {
  title: "Website payment status | Arcetrix",
  description: "Check the status of an Arcetrix website deposit.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ReturnPage({ searchParams }: { searchParams: Promise<{ reference?: string | string[] }> }) {
  const { reference } = await searchParams;
  const value = typeof reference === "string" ? reference.slice(0, 64) : "";
  return (
    <CheckoutFrame title="Check your website payment" intro="Use your Arcetrix reference to see whether Kora has confirmed your deposit.">
      <PaymentStatus key={value} reference={value} />
    </CheckoutFrame>
  );
}
