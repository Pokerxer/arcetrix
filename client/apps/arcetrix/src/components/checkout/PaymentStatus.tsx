"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatNaira as naira } from "@/content/website-pricing";
import { IconAlert, IconCheck, IconClock } from "./icons";
import styles from "./checkout.module.css";

type Receipt = {
  reference: string;
  packageName: string;
  depositNgn: number;
  buildBalanceNgn: number;
  status: "pending" | "paid" | "failed";
};

function clearFinishedAttempt(reference: string) {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith("arcetrix-website-attempt:") && `arc-web-${sessionStorage.getItem(key)}` === reference) {
        sessionStorage.removeItem(key);
      }
    }
  } catch { /* Receipt remains visible when browser storage is disabled. */ }
}

export default function PaymentStatus({ reference }: { reference: string }) {
  const router = useRouter();
  const [receipt, setReceipt] = useState<Receipt>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(Boolean(reference));
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!reference) return;
    const controller = new AbortController();
    async function verify() {
      try {
        const response = await fetch(`/api/checkout/verify/?reference=${encodeURIComponent(reference)}`, {
          signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || "Could not check this payment.");
        if (controller.signal.aborted) return;
        setReceipt(result);
        if (result.status === "failed" || result.status === "paid") clearFinishedAttempt(reference);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not check this payment.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void verify();
    return () => controller.abort();
  }, [reference, revision]);

  function openReference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = String(form.get("reference") || "").trim();
    if (value) router.push(`/checkout/return/?reference=${encodeURIComponent(value)}`);
  }

  if (!reference) {
    return <form className={styles.form} onSubmit={openReference}>
      <h2>Find a website payment</h2>
      <label htmlFor="payment-reference">Arcetrix payment reference</label>
      <input id="payment-reference" name="reference" autoCapitalize="none" spellCheck={false} maxLength={64} required className={styles.lookupInput} />
      <p className={styles.hint}>Your Arcetrix reference starts with “arc-web-” — keep it so you can check payment status.</p>
      <button className="primary" type="submit">Check payment status</button>
    </form>;
  }

  const state = receipt?.status;
  const title = busy ? "Checking payment…" : error ? "We couldn’t check this payment" :
    state === "paid" ? "Website deposit confirmed" : state === "failed" ? "Payment did not complete" : "Payment confirmation pending";
  const details = state === "paid"
    ? "Arcetrix has recorded your deposit. The next step is to arrange your project kickoff with us."
    : state === "failed"
      ? "Kora marked this payment unsuccessful. If your bank shows a debit, contact Arcetrix with your reference before paying again."
      : "If you have just paid, allow time for Kora to confirm it. If your bank shows a debit, check this reference again before making another payment.";

  const chipClass = state === "paid" ? styles.chipInk : state === "failed" ? styles.chipSolid : styles.chipTint;
  const stateClass = state === "paid" ? styles.statePaid : state === "failed" ? styles.stateFailed : "";

  return <article className={`${styles.receipt} ${stateClass}`.trim()}>
    <div className={styles.statusHead}>
      <span className={`${styles.stateChip} ${chipClass}`} aria-hidden="true">
        {state === "paid" ? <IconCheck /> : state === "failed" ? <IconAlert /> : <IconClock />}
      </span>
      <div role="status" aria-live="polite">
        <h2>{title}</h2>
        {error && <p>{error}</p>}
        {!error && !busy && <p>{details}</p>}
      </div>
    </div>
    <dl className={styles.specs}>
      <div><dt>Payment reference</dt><dd className={styles.reference}>{reference}</dd></div>
      {receipt && <div><dt>Website package</dt><dd>{receipt.packageName}</dd></div>}
      {receipt && <div><dt>{state === "paid" ? "Deposit received" : "Deposit amount"}</dt><dd>{naira(receipt.depositNgn)}</dd></div>}
      {receipt && state === "paid" && <div><dt>Remaining build balance</dt><dd>{naira(receipt.buildBalanceNgn)}</dd></div>}
    </dl>
    <div className={styles.actions}>
      {state === "paid" && <Link className="primary" href="/contact/?interest=websites">Arrange your project kickoff</Link>}
      {state !== "paid" && <button className="primary" disabled={busy} onClick={() => {
        setBusy(true);
        setError("");
        setRevision((value) => value + 1);
      }}>Check again</button>}
      {state === "failed" && <Link href="/pricing/#websites">Return to website pricing</Link>}
      <Link href="/support/#payment-help">Get help with this payment</Link>
    </div>
  </article>;
}
