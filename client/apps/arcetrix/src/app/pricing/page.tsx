import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { CorePricing, WebsitePricing } from "@/components/pricing/PlanSections";
import styles from "@/components/pricing/pricing.module.css";

export const metadata: Metadata = {
  title: "Pricing | Arcetrix",
  description:
    "Compare Arcetrix Core subscriptions and fixed-scope managed website pricing in naira. See what each plan includes and how payment works.",
  alternates: { canonical: "/pricing/" },
};

/** Equal-weight "which one are you?" targets. Anchors must match #core / #websites below. */
const HERO_TARGETS = [
  { href: "#core", kicker: "For your operations", name: "Arcetrix Core", blurb: "Compare workspace subscriptions" },
  { href: "#websites", kicker: "For your customer-facing brand", name: "Managed Websites", blurb: "Compare build and care packages" },
] as const;

export default function PricingPage() {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main" className={styles.page}>
        <div className="band">
          <section className={styles.hero} aria-labelledby="pricing-title">
            <div>
              <h1 id="pricing-title">Pricing for your next step.</h1>
              <p>Choose a Core workspace for your team or get a branded website built and managed by Arcetrix. Prices are in Nigerian naira.</p>
            </div>
            <nav className={styles.heroLinks} aria-label="Choose what you are pricing">
              {HERO_TARGETS.map((target) => (
                <a key={target.href} href={target.href}>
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
            <p>Marketplace seller terms depend on your agreement with DrinksHarbour. Shoppers see product and delivery charges at DrinksHarbour checkout.</p>
          </div>
          <Link className={styles.button} href="/drinksharbour/">Explore DrinksHarbour</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
