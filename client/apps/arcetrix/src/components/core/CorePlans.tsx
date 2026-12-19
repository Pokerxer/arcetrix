import Link from "next/link";
import { PiArrowUpRight, PiCheck } from "react-icons/pi";
import { RegionSwitch } from "@/components/region/RegionSwitch";
import { PriceRange } from "@/components/pricing/Prices";
import Reveal from "./Reveal";
import { CORE_ADDONS, CORE_CAPABILITIES, CORE_PLANS, CORE_TRIAL_DAYS } from "@/content/core";
import { CORE_CONTACT, CORE_PRICING } from "./FeatureSections";
import styles from "./core-marketing.module.css";
import { CORE_ADDON_PRICES_USD, CORE_PRICES_USD, formatUsdList } from "@/content/international-pricing";
import { formatNaira } from "@/content/website-pricing";
import { RegionPrice } from "@/components/region/RegionPrice";


export function CoreCapabilities() {
  return (
    <section className={styles.panel} aria-labelledby="core-capabilities">
      <div className={styles.capabilities}>
        <div>
          <p className={styles.eyebrow}>Capabilities</p>
          <h2 id="core-capabilities">One workspace. Every part of the sale.</h2>
          <p>Assign your team access by role and location, then use Core to handle sales from your shop or connected online channels.</p>
          <div className={styles.actions}>
            <Link href="/websites/">Connect your own website <PiArrowUpRight aria-hidden="true" /></Link>
            <Link href="/drinksharbour/">Explore DrinksHarbour <PiArrowUpRight aria-hidden="true" /></Link>
          </div>
        </div>
        <ul>
          {CORE_CAPABILITIES.map(({ title, description, icon: Icon }) => (
            <li key={title}>
              <Icon size={23} aria-hidden />
              <div><h3>{title}</h3><p>{description}</p></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function CorePlans() {
  return (
    <section id="pricing" className={styles.section} aria-labelledby="core-plans">
      <header className={styles.sectionHeading}>
        <p className={styles.eyebrow}>Plans &amp; pricing</p>
        <h2 id="core-plans">Core plans and pricing</h2>
        <p>Standard plans cost <PriceRange item="core" /> per workspace each month. Eligible new workspaces get a {CORE_TRIAL_DAYS}-day trial with up to 50 products.</p>
        <RegionSwitch />
      </header>
      <Reveal>
        <div className={styles.plans}>
          {CORE_PLANS.map(({ name, priceMonthly, summary, limits, features }) => (
            <article key={name}>
              <h3>{name}</h3>
              <p className={styles.planSummary}>{summary}</p>
              <p className={styles.price}>{priceMonthly === null ? "On request" : <><RegionPrice intl={CORE_PRICES_USD[name] == null ? "By quote" : formatUsdList(CORE_PRICES_USD[name])} ng={formatNaira(priceMonthly)} /> <small>/ month</small></>}</p>
              <p className={styles.planLabel}>Included</p>
              <ul className={styles.planIncludes}>
                {features.map((feature) => <li key={feature}><PiCheck aria-hidden="true" />{feature}</li>)}
              </ul>
              <ul className={styles.planMeta}>
                {limits.map((limit) => <li key={limit}>{limit}</li>)}
              </ul>
              <Link href={`${CORE_CONTACT}&plan=${name.toLowerCase()}`}>{priceMonthly === null ? "Discuss a custom plan" : `Ask about ${name}`} <PiArrowUpRight aria-hidden="true" /></Link>
            </article>
          ))}
        </div>
      </Reveal>
      <p className={styles.addOns}>Location add-ons are available on Pro and above. {CORE_ADDONS.map(({ name, priceMonthly }, index) => (
        <span key={name}>{index ? " · " : ""}{name} <RegionPrice intl={formatUsdList(CORE_ADDON_PRICES_USD[name])} ng={formatNaira(priceMonthly)} />/month</span>
      ))}.</p>
      <Link href={CORE_PRICING} className={styles.primary}>Compare Core plans <PiArrowUpRight aria-hidden="true" /></Link>
    </section>
  );
}

export function CoreOnboarding() {
  return (
    <section className={styles.panel} aria-labelledby="core-onboarding">
      <header className={styles.sectionHeading}>
        <p className={styles.eyebrow}>Getting started</p>
        <h2 id="core-onboarding">From first demo to everyday use</h2>
        <p>We’ll walk through your products, locations and the work your team needs to do.</p>
      </header>
      <ol>
        <li><h3>Show us how you work</h3><p>Request a demo and share what you sell, where you sell it and which tasks you want to bring into Core.</p></li>
        <li><h3>Set up your workspace</h3><p>Start with a sample of your products, prices and stock. Add team members and give each person the right access.</p></li>
        <li><h3>Choose a plan</h3><p>Prepay for 1, 3, 6 or 12 months. <span className="region-intl">Arcetrix invoices your business in US dollars.</span><span className="region-ng">Your billing manager can pay in naira from Settings → Billing in Core.</span></p></li>
      </ol>
    </section>
  );
}
