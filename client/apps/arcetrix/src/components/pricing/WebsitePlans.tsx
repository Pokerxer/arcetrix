import Link from "next/link";
import { WEBSITE_PLANS } from "@/content/website-pricing";
import { getFx } from "@/lib/fx";
import { fxNote, price, type Fx } from "@/lib/price";
import { ChooseGuide, type GuideItem } from "./ChooseGuide";
import { Inclusions } from "./shared";
import pageStyles from "./pricing.module.css";
import styles from "./plan-cards.module.css";

type WebsitePlan = (typeof WEBSITE_PLANS)[number];

const WEBSITE_STEPS = [
  { title: "Confirm your scope", body: "Tell us what the site needs to do. We confirm the pages, deliverables and timing with you." },
  { title: "Pay the kickoff deposit", body: "Pay 50% of the build through hosted checkout. We use the agreed scope and deposit to schedule the build." },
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

function WebsitePlanCard({ plan, fx }: { plan: WebsitePlan; fx: Fx | null }) {
  return (
    <article className={`${styles.card} ${styles.websiteCard}`}>
      <h3>{plan.name}</h3>
      <p className={styles.forLine}>{plan.summary}</p>
      <p className={styles.price}>
        <strong>{price(plan.buildPriceNgn, fx)}</strong>
        <span> one-time build</span>
      </p>
      <dl className={styles.breakdown}>
        <div className={styles.breakdownMain}>
          <dt>Kickoff deposit</dt>
          <dd>{price(plan.depositNgn, fx)}</dd>
        </div>
        <div>
          <dt>Balance before launch</dt>
          <dd>{price(plan.buildPriceNgn - plan.depositNgn, fx)}</dd>
        </div>
        <div>
          <dt>Care from launch</dt>
          <dd>{price(plan.monthlyNgn, fx)}<span> / month</span></dd>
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
      <Link
        className={`${pageStyles.button} ${pageStyles.checkoutButton} ${styles.action}`}
        href={`/checkout/?plan=${plan.id}`}
      >
        Review {plan.name} deposit
      </Link>
    </article>
  );
}

export async function WebsitePricing() {
  const fx = await getFx();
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
          <p className={pageStyles.sectionLead}>Launch packages cover design and build under your brand, on top of your Core workspace. The monthly care fee covers managed hosting, maintenance and an allowance for content updates.</p>
          <p className={pageStyles.fxNote}>{fxNote(fx)}</p>
        </div>
        <Link className={pageStyles.textLink} href="/websites/">Explore website services <span aria-hidden="true">↗</span></Link>
      </div>
      <ChooseGuide title="Which package fits?" items={WEBSITE_GUIDE} />
      <div className={styles.grid}>
        {WEBSITE_PLANS.map((plan) => <WebsitePlanCard key={plan.id} plan={plan} fx={fx} />)}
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
