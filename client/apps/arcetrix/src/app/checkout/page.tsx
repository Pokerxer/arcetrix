import type { Metadata } from "next";
import Link from "next/link";
import CheckoutFrame from "@/components/checkout/CheckoutFrame";
import CheckoutForm from "@/components/checkout/CheckoutForm";
import { IconInfo } from "@/components/checkout/icons";
import styles from "@/components/checkout/checkout.module.css";
import { WEBSITE_PLANS, formatNaira } from "@/content/website-pricing";
import { checkoutAvailable } from "@/lib/checkout/config";

export const metadata: Metadata = {
  title: "Website deposit checkout | Arcetrix",
  description: "Review your Arcetrix website package and pay its project kickoff deposit.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  const { plan: planId } = await searchParams;
  const plan = WEBSITE_PLANS.find((item) => item.id === planId);
  // Online deposits are the Nigeria price book only, charged in naira by Kora. International
  // buyers request a USD quote instead (tasks/global-positioning-and-pricing.md).
  const naira = formatNaira;
  if (!plan) {
    return <CheckoutFrame title="Website deposit checkout" intro="This checkout is for website deposits in Nigeria. Choose a package to review the amount due in naira.">
      <p className={styles.hint}>Outside Nigeria? <a href="/pricing/?region=international#websites">See US dollar packages and request a quote</a>.</p>
      <ul className={styles.packageList}>{WEBSITE_PLANS.map((item) => <li key={item.id}>
        <Link href={`/checkout/?plan=${item.id}`}>
          <span className={styles.packageName}>
            <strong>{item.name}</strong>
            <span className={styles.packageSummary}>{item.summary}</span>
          </span>
          <span className={styles.packageFigures}>
            <span>{naira(item.buildPriceNgn)} build</span>
            <span className={styles.depFigure}>{naira(item.depositNgn)} deposit</span>
            <span>{naira(item.monthlyNgn)}/mo care</span>
          </span>
        </Link>
      </li>)}</ul>
      <p className={styles.hint}><Link href="/pricing/#websites">Compare the packages on the pricing page</Link></p>
      <p className={styles.hint}><Link href="/checkout/return/">Check an existing payment</Link></p>
    </CheckoutFrame>;
  }

  const available = checkoutAvailable();
  return (
    <CheckoutFrame title="Review your website deposit" intro={`Pay the initial deposit for the ${plan.name} package once you’ve confirmed the project scope with Arcetrix.`}>
      {available && <>
        <p className={`${styles.kicker} ${styles.howLabel}`}>How this works</p>
        <ol className={styles.howStrip}>
          <li><span className={styles.howNum} aria-hidden="true">01</span><p>Confirm the project scope with Arcetrix in writing.</p></li>
          <li><span className={styles.howNum} aria-hidden="true">02</span><p>Pay the deposit on Kora’s hosted payment page.</p></li>
          <li><span className={styles.howNum} aria-hidden="true">03</span><p>Check your deposit back here with your Arcetrix reference.</p></li>
        </ol>
      </>}
      <div className={styles.grid}>
        <aside className={styles.summary} aria-labelledby="package-summary">
          <p className={styles.summaryTag}>Order summary</p>
          <h2 id="package-summary">{plan.name}</h2>
          <dl className={styles.specs}>
            <div><dt>One-time website build</dt><dd>{naira(plan.buildPriceNgn)}</dd></div>
            <div><dt>Build balance due before launch</dt><dd>{naira(plan.buildPriceNgn - plan.depositNgn)}</dd></div>
            <div className={styles.careRow}><dt>Website care from launch</dt><dd>{naira(plan.monthlyNgn)}/mo</dd></div>
            <div className={styles.total}><dt>Deposit due now</dt><dd>{naira(plan.depositNgn)}</dd></div>
          </dl>
          <p className={styles.summaryNote}>Kora charges the amount in Nigerian naira. Outside Nigeria? <a href={`/contact/?interest=websites&plan=${plan.id}&region=international`}>Request an international quote</a> in US dollars instead. Website care and the required Core subscription are billed separately. If your project needs additional work or services, Arcetrix will confirm any extra costs in writing.</p>
          <Link href="/checkout/return/">Check an existing payment</Link>
        </aside>
        {available ? <CheckoutForm key={plan.id} plan={plan} /> : <div className={`${styles.receipt} ${styles.fallback}`}>
          <span className={`${styles.stateChip} ${styles.chipTint}`} aria-hidden="true"><IconInfo /></span>
          <h2>Arrange your deposit</h2>
          <p>Online payment is currently unavailable. Contact Arcetrix to confirm your project scope and arrange your deposit.</p>
          <Link className="primary" href="/contact/?interest=websites">Contact Arcetrix</Link>
          <p className={styles.fallbackNote}>You can still check a payment you already made. <Link href="/checkout/return/">Check payment status</Link></p>
        </div>}
      </div>
    </CheckoutFrame>
  );
}
