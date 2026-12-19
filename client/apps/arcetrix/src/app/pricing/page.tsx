import type { Metadata } from "next";
import { RegionSwitch } from "@/components/region/RegionSwitch";
import { PriceRange } from "@/components/pricing/Prices";
import { COMMISSION_MAX, COMMISSION_MIN } from "@/content/drinksharbour";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { CorePricing, WebsitePricing } from "@/components/pricing/PlanSections";
import styles from "@/components/pricing/pricing.module.css";
import { CORE_FROM_PRICE_USD, WEBSITE_FROM_PRICE_USD, formatUsdList } from "@/content/international-pricing";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "POS and Inventory Software Pricing | Arcetrix",
  description: `Compare Arcetrix Core plans from ${formatUsdList(CORE_FROM_PRICE_USD)}/month and website builds from ${formatUsdList(WEBSITE_FROM_PRICE_USD)}. Estimate monthly care and see Nigerian naira pricing.`,
  path: "/pricing/",
});

/** Equal-weight "which one are you?" targets. Anchors must match #core / #websites below. */
const HERO_TARGETS = [
  { href: "#core", art: "counter", kicker: "Software subscription", name: "Arcetrix Core", blurb: <><PriceRange item="core" /> per month</> },
  { href: "#websites", art: "desktop", kicker: "Design and hosting", name: "Managed Websites", blurb: <><PriceRange item="build" /> to build<br /><PriceRange item="care" /> per month for care</> },
] as const;

export default function PricingPage() {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main" className={styles.page}>
        <div className="band">
          <section className={styles.hero} aria-labelledby="pricing-title">
            <div>
              <h1 id="pricing-title">Simple pricing for POS, inventory and websites.</h1>
              <p>Choose a Core plan for your team. If you add a managed website, budget for a one-time build and monthly care.</p>
              <RegionSwitch />
            </div>
            <nav className={styles.heroLinks} aria-label="Choose what you are pricing">
              {HERO_TARGETS.map((target) => (
                <a key={target.href} href={target.href}>
                  <Image src={`/art/studio/${target.art}.webp`} alt="" width={120} height={84} />
                  <span className={styles.heroTarget}>
                    <span className={styles.heroKicker}>{target.kicker}</span>
                    <strong>{target.name}</strong>
                    <small>{target.blurb}</small>
                  </span>
                  <span className={styles.heroArrow} aria-hidden="true">↓</span>
                </a>
              ))}
            </nav>
          </section>
        </div>
        <CorePricing />
        <WebsitePricing />
        <section className={styles.market} aria-labelledby="market-pricing-title">
          <div>
            <h2 id="market-pricing-title">Selling through DrinksHarbour?</h2>
            <p>In Nigeria, sellers can choose a commission of {COMMISSION_MIN}%–{COMMISSION_MAX}% per sale based on their Core plan, or agree a markup on cost with DrinksHarbour.</p>
          </div>
          <Link className={styles.button} href="/drinksharbour/#commission">Compare seller terms</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
