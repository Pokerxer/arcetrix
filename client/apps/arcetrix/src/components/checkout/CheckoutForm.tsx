"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CHECKOUT_AGREEMENT_VERSION } from "@/lib/checkout/terms";
import { formatNaira as naira } from "@/content/website-pricing";
import { IconAlert } from "./icons";
import styles from "./checkout.module.css";

export type CheckoutPlan = {
  id: string;
  name: string;
  depositNgn: number;
  buildPriceNgn: number;
  monthlyNgn: number;
};

const attemptKey = "arcetrix-website-attempt";

export default function CheckoutForm({ plan }: { plan: CheckoutPlan }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; reference?: string }>();
  const active = useRef(false);
  const attempt = useRef<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError(undefined);
    const fields = new FormData(event.currentTarget);
    try {
      const key = `${attemptKey}:${plan.id}`;
      try {
        attempt.current ||= sessionStorage.getItem(key) || crypto.randomUUID();
        sessionStorage.setItem(key, attempt.current);
      } catch {
        attempt.current ||= crypto.randomUUID();
      }
      const response = await fetch("/api/checkout/initialize/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: plan.id,
          attemptId: attempt.current,
          name: fields.get("name"),
          email: fields.get("email"),
          business: fields.get("business"),
          buildPriceNgn: plan.buildPriceNgn,
          depositNgn: plan.depositNgn,
          monthlyNgn: plan.monthlyNgn,
          agreementVersion: CHECKOUT_AGREEMENT_VERSION,
        }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.checkoutUrl !== "string") {
        setError({ message: result.message || "Could not open checkout.", reference: result.reference });
        return;
      }
      const checkout = new URL(result.checkoutUrl);
      if (checkout.origin !== "https://checkout.korapay.com") throw new Error("Unexpected checkout origin");
      window.location.assign(checkout.href);
      return;
    } catch {
      setError({
        message: "Checkout could not open. Try again with the same details or check your payment status.",
        reference: attempt.current ? `arc-web-${attempt.current}` : undefined,
      });
    } finally {
      active.current = false;
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={styles.form}>
      <h2>Project contact</h2>
      <p>Arcetrix will use these details to coordinate your build and follow up on the deposit.</p>
      <label htmlFor="checkout-name">Full name</label>
      <input id="checkout-name" name="name" autoComplete="name" minLength={2} maxLength={100} required />
      <label htmlFor="checkout-business">Business name</label>
      <input id="checkout-business" name="business" autoComplete="organization" minLength={2} maxLength={100} required />
      <label htmlFor="checkout-email">Email address</label>
      <input id="checkout-email" name="email" type="email" autoComplete="email" maxLength={254} required />
      <div className={styles.agreement}>
        <input id="checkout-agreement" name="agreement" type="checkbox" required />
        <label htmlFor="checkout-agreement">
          I’ve confirmed my project scope with Arcetrix and accept the <Link href="/terms/" target="_blank">terms of use</Link>,
          {" "}<Link href="/payments-policy/" target="_blank">payments policy</Link> and <Link href="/privacy/" target="_blank">privacy notice</Link>.
        </label>
      </div>
      {error && <div className={styles.notice} role="alert">
        <IconAlert />
        <div>
          <p>{error.message}</p>
          {error.reference && <Link className={styles.noticeLink} href={`/checkout/return/?reference=${encodeURIComponent(error.reference)}`}>Check payment status</Link>}
        </div>
      </div>}
      <button className="primary" type="submit" disabled={busy}>
        {busy ? "Opening Kora…" : `Pay ${naira(plan.depositNgn)} with Kora`}
      </button>
      <div className={styles.ctaMeta}>
        <p className={styles.hint}>Kora opens its hosted payment page to collect your payment details.</p>
        <p className={styles.afterPay}>After payment, check your deposit here with your Arcetrix reference. <Link href="/checkout/return/">Check payment status</Link></p>
      </div>
    </form>
  );
}
