import Link from "next/link";
import { MonthlyEstimate } from "./MonthlyEstimate";
import { paidPlans, websiteCosts } from "./Prices";
import { WEBSITE_PLANS, formatNaira } from "@/content/website-pricing";
import { WEBSITE_PRICES_USD, formatUsdList } from "@/content/international-pricing";
import { RegionPrice } from "@/components/region/RegionPrice";
import { RegionSwitch } from "@/components/region/RegionSwitch";
import { ChooseGuide, type GuideItem } from "./ChooseGuide";
import { Inclusions } from "./shared";
import pageStyles from "./pricing.module.css";
import styles from "./plan-cards.module.css";

type WebsitePlan = (typeof WEBSITE_PLANS)[number];

const WEBSITE_STEPS = [
  { title: "Confirm your scope", body: "Tell us what the site needs to do. We confirm the pages, deliverables and timing with you." },
  { title: "Pay the kickoff deposit", body: "Pay 50% of the build to book your slot. We invoice in US dollars outside Nigeria. Businesses in Nigeria can pay online in naira." },
  { title: "Approve and launch", body: "Pay the remaining build balance after approval and before launch. Monthly care starts when the site goes live." },
];

/**
 * Derived word-for-word from each plan's published summary, plus the custom
 * quote path. No new claims — this is the "which one are you?" chooser.
 */
const WEBSITE_GUIDE: readonly GuideItem[] = [
  { body: "A clear online home that captures enquiries.", answer: "→ Brand Site" },
  { body: "Customers browse your products before they ask for a quote.", answer: "→ Showroom" },
  { body: "You accept orders and payments on your own branded site.", answer: "→ Online Store" },
  { body: "A larger catalogue, more languages, migration or an integration.", answer: "→ Custom quote" },
];

function WebsitePlanCard({ plan }: { plan: WebsitePlan }) {
  const usd = WEBSITE_PRICES_USD[plan.id];
  const both = (ngn: number, dollars: number | undefined) => (
    <RegionPrice intl={dollars === undefined ? "By quote" : formatUsdList(dollars)} ng={formatNaira(ngn)} />
  );
  return (
    <article className={`${styles.card} ${styles.websiteCard}`}>
      <h3>{plan.name}</h3>
      <p className={styles.forLine}>{plan.summary}</p>
      <p className={styles.price}>
        <strong>{both(plan.buildPriceNgn, usd?.build)}</strong>
        <span> one-time build</span>
      </p>
      <dl className={styles.breakdown}>
        <div className={styles.breakdownMain}>
          <dt>Kickoff deposit</dt>
          <dd>{both(plan.depositNgn, usd?.deposit)}</dd>
        </div>
        <div>
          <dt>Balance before launch</dt>
          <dd>{both(plan.buildPriceNgn - plan.depositNgn, usd && usd.build - usd.deposit)}</dd>
        </div>
        <div>
          <dt>Care from launch</dt>
          <dd>{both(plan.monthlyNgn, usd?.monthly)}<small> / month</small></dd>
        </div>
      </dl>
      <div className={styles.cardBody}>
        <Inclusions label="Includes" items={[
          `Up to ${plan.pages} pages`,
          ...(plan.catalogueEntries ? [`Up to ${plan.catalogueEntries} launch catalogue entries`] : []),
          ...plan.features,
          `${plan.careHours} ${plan.careHours === 1 ? "hour" : "hours"} of content updates per month`,
        ]} />
      </div>
      {/* Online deposits charge naira (Kora), so only the Nigeria book links to checkout. */}
      <Link
        className={`region-ng ${pageStyles.button} ${pageStyles.checkoutButton} ${styles.action}`}
        href={`/checkout/?plan=${plan.id}`}
      >
        Review {plan.name} deposit
      </Link>
      <Link
        className={`region-intl ${pageStyles.button} ${pageStyles.checkoutButton} ${styles.action}`}
        href={`/contact/?interest=websites&plan=${plan.id}&region=international`}
      >
        Request a quote for {plan.name}
      </Link>
    </article>
  );
}

export function WebsitePricing() {
  return (
    <section
      id="websites"
      className={`${pageStyles.section} ${pageStyles.sectionTint}`}
      aria-labelledby="website-pricing-title"
    >
      <div className={pageStyles.sectionIntro}>
        <div>
          <p className={pageStyles.sectionKicker}>Website build and care</p>
          <h2 id="website-pricing-title">Managed Websites</h2>
          <p className={pageStyles.sectionLead}>Each website requires a separate Core subscription. Care starts at launch and covers hosting, maintenance and time for content updates.</p>
          <p className={pageStyles.fxNote}>
            <span className="region-intl">International prices in US dollars. We design, build and run your site remotely, wherever you trade.</span>
            <span className="region-ng">Nigeria prices in naira. The online deposit is charged in naira through Kora.</span>
          </p>
          <RegionSwitch />
        </div>
        <Link className={pageStyles.textLink} href="/websites/">Explore website services <span aria-hidden="true">↗</span></Link>
      </div>
      <MonthlyEstimate plans={paidPlans} websites={websiteCosts} />
      <ChooseGuide title="Which package fits?" items={WEBSITE_GUIDE} />
      <div className={styles.grid}>
        {WEBSITE_PLANS.map((plan) => <WebsitePlanCard key={plan.id} plan={plan} />)}
      </div>
      <div className={styles.custom}>
        <div>
          <h3>Need a custom site?</h3>
          <p>Get a quote for a larger catalogue, multiple languages, migration, or a Core or third-party integration.</p>
        </div>
        <Link className={`${pageStyles.button} ${styles.customAction}`} href="/contact/?interest=websites">Discuss your project</Link>
      </div>
      <section className={styles.payment} aria-labelledby="website-payment-title">
        <h3 id="website-payment-title">How website payment works</h3>
        <ol className={styles.steps}>
          {WEBSITE_STEPS.map(({ title, body }) => (
            <li key={title}>
              <strong>{title}</strong>
              <p>{body}</p>
            </li>
          ))}
        </ol>
        <Link className={pageStyles.textLink} href="/contact/?interest=websites">Contact us to confirm your project scope</Link>
        <p>Supply approved brand assets, copy and product data. Domain registration, paid licences, gateway fees and any Core plan are separate. See our <Link className={pageStyles.textLink} href="/payments-policy/">payment and refund policy</Link>.</p>
      </section>
    </section>
  );
}
