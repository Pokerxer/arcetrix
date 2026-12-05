import Link from "next/link";
import { CORE_ADDONS, CORE_PLANS, CORE_TRIAL_DAYS, type CorePlan } from "@/content/core";
import { formatNaira } from "@/content/website-pricing";
import { ChooseGuide, type GuideItem } from "./ChooseGuide";
import { Inclusions } from "./shared";
import pageStyles from "./pricing.module.css";
import styles from "./plan-cards.module.css";

/**
 * Guidance only — every line restates a fact already published on this page or in
 * the plan data (no new claims, no figures beyond the frozen content files).
 */
const CORE_GUIDE: readonly GuideItem[] = [
  {
    body: "Match each plan's limits to the products, staff and locations you run today.",
    answer: "Start where your count fits",
  },
  {
    body: "Each step up adds product, staff and location capacity.",
    answer: "Growth → Pro → Enterprise",
  },
  {
    body: "Additional shops and warehouses are add-ons on the larger plans, not separate products.",
    answer: "From Pro upward",
  },
];

function CorePlanCard({ plan }: { plan: CorePlan }) {
  const isQuote = plan.priceMonthly === null;
  return (
    <article className={styles.card}>
      <h3>{plan.name}</h3>
      <p className={styles.forLine}>{plan.summary}</p>
      <p className={styles.price}>
        <strong>{plan.priceMonthly === null ? "By quote" : formatNaira(plan.priceMonthly)}</strong>
        {plan.priceMonthly !== null && <span> / month</span>}
      </p>
      <div className={styles.cardBody}>
        <Inclusions label="Limits" items={plan.limits} variant="caps" />
        <Inclusions label="Includes" items={plan.features} />
      </div>
      <Link
        className={`${pageStyles.button} ${styles.action}`}
        href={`/contact/?interest=core&plan=${plan.name.toLowerCase()}`}
      >
        {isQuote ? "Discuss Custom" : `Ask about ${plan.name}`}
      </Link>
    </article>
  );
}

export function CorePricing() {
  return (
    <section id="core" className={pageStyles.section} aria-labelledby="core-pricing-title">
      <div className={pageStyles.sectionIntro}>
        <div>
          <p className={pageStyles.sectionKicker}>Software subscription</p>
          <h2 id="core-pricing-title">Arcetrix Core</h2>
          <p className={pageStyles.sectionLead}>Start with the products, team and locations you run today.</p>
        </div>
        <Link className={pageStyles.textLink} href="/core/">Explore Core features <span aria-hidden="true">↗</span></Link>
      </div>
      <p className={pageStyles.trialNote}>
        <strong>New workspaces start with a {CORE_TRIAL_DAYS}-day trial for up to 50 products.</strong>
      </p>
      <ChooseGuide title="How to choose" items={CORE_GUIDE} />
      <div className={styles.grid}>
        {CORE_PLANS.map((plan) => <CorePlanCard key={plan.name} plan={plan} />)}
      </div>
      <div className={styles.coreNotes}>
        <div>
          <h3>Billing and onboarding</h3>
          <p>Pay for 1, 3, 6 or 12 months from Settings → Billing in your Core workspace. Arcetrix can help you choose a plan and get set up.</p>
        </div>
        <div>
          <h3>Additional locations</h3>
          <p>Available with Pro, Enterprise, Venue and Custom.</p>
          <dl className={styles.addons}>
            {CORE_ADDONS.map(({ name, priceMonthly }) => (
              <div key={name}><dt>{name}</dt><dd>{formatNaira(priceMonthly)} / month</dd></div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
