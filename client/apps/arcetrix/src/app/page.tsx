import type { Metadata } from "next";
import Link from "next/link";
import { Armchair, Boxes, Globe2, ShoppingBag, Store, Warehouse, Wine } from "lucide-react";
import HeroArt from "@/components/HeroArt";
import { Arrow, SiteFooter, SiteHeader } from "@/components/site-chrome";
import ProofScreens from "@/components/landing/ProofScreens";
import styles from "@/components/landing/landing.module.css";
import home from "@/components/landing/home.module.css";
import { BUSINESS_SOLUTIONS } from "@/content/business-solutions";
import { OFFERINGS } from "@/content/offerings";

export const metadata: Metadata = {
  title: "Arcetrix | Business software, marketplace and websites",
  description: "Manage inventory and sales with Arcetrix Core, reach beverage shoppers through DrinksHarbour, or build a managed website under your own brand.",
  alternates: { canonical: "/" },
};

const offerings = [
  { id: "core", icon: Boxes, category: "Business software", label: "Explore Core" },
  { id: "drinksharbour", icon: ShoppingBag, category: "Beverage marketplace", label: "Explore DrinksHarbour" },
  { id: "websites", icon: Globe2, category: "Website design & management", label: "Explore websites" },
] as const;

const channelExample = [
  ["At the counter", "Staff sell in the shop and record stock movements at that location."],
  ["On the retailer’s site", "Direct customers shop under the retailer’s brand. Orders come back to Core."],
  ["On DrinksHarbour", "Marketplace shoppers order an approved selection and receive updates from DrinksHarbour."],
] as const;

const solutionIcons = { retail: Store, wholesale: Warehouse, showrooms: Armchair, beverage: Wine } as const;

export default function Home() {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main">
        <div className="band">
          <section className={styles.homeHero} aria-labelledby="home-title">
            <div>
              <p className={styles.kicker}>Arcetrix</p>
              <h1 id="home-title">One workspace.<br />Every channel.</h1>
              <p>Run stock, sales and fulfilment in Arcetrix Core. Reach customers through your own website, the shop counter and our beverage marketplace.</p>
              <div className={styles.actions}>
                <a className="primary" href="#offerings">Explore what we offer <Arrow /></a>
                <Link className="simple" href="/contact/">Talk to Arcetrix <Arrow /></Link>
              </div>
            </div>
            <HeroArt />
          </section>
        </div>

        <section id="offerings" className={styles.section} aria-labelledby="offerings-title">
          <div className={styles.sectionHeading}>
            <h2 id="offerings-title">Start where your business needs help</h2>
            <p>Use each offering on its own, or connect your sales channels to one Core workspace.</p>
          </div>
          <div className={home.offerGrid}>
            {offerings.map(({ id, icon: Icon, category, label }) => {
              const offering = OFFERINGS[id];
              return (
                <article key={id} className={home.offerCard} data-offering={id}>
                  <Icon aria-hidden="true" size={26} strokeWidth={1.5} />
                  <p className={styles.kicker}>{category}</p>
                  <h3>{offering.name}</h3>
                  <p className={home.offerSummary}>{offering.summary}</p>
                  <ul>{offering.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
                  <Link className={`${styles.textLink} ${home.cardAction}`} href={`/${id}/`}>{label} <Arrow /></Link>
                </article>
              );
            })}
          </div>
        </section>

        <ProofScreens />

        <section id="how-it-works" className={styles.example} aria-labelledby="example-title">
          <div className={styles.sectionHeading}>
            <h2 id="example-title">How a retailer connects all three</h2>
            <p>A beverage retailer manages products, prices and quantities for two shops and a warehouse in Core. Each channel can offer a different range and fulfil from the locations the retailer chooses.</p>
          </div>
          <div className={home.flowDiagram}>
            <ul className={home.flowChannels}>
              {channelExample.map(([channel, copy]) => (
                <li key={channel}>
                  <h3>{channel}</h3>
                  <p>{copy}</p>
                </li>
              ))}
            </ul>
            <div className={home.flowJoin} aria-hidden="true"><span>↓</span><span>↓</span><span>↓</span></div>
            <div className={home.flowCore}>
              <p className={styles.kicker}>Arcetrix Core</p>
              <h3>One order queue behind every channel</h3>
              <p>Orders arrive in Core with their source recorded. Staff fulfil them from the shop or warehouse that can serve the order, and availability updates follow the rules for each connected channel.</p>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="home-solutions">
          <div className={styles.sectionHeading}>
            <h2 id="home-solutions">Find your workflow</h2>
            <p>See how each offering fits the way you buy, sell and serve customers.</p>
          </div>
          <ul className={home.solutionGrid}>
            {BUSINESS_SOLUTIONS.map(({ id, name, outcome }) => {
              const Icon = solutionIcons[id];
              return (
                <li key={id}>
                  <Link className={home.solutionCard} href={`/solutions/#${id}`}>
                    <span className={home.solutionIcon}><Icon aria-hidden="true" size={21} strokeWidth={1.6} /></span>
                    <span className={home.solutionCopy}><strong>{name}</strong><small>{outcome}</small></span>
                    <Arrow />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section id="contact" className={styles.closing} aria-labelledby="home-contact">
          <div><h2 id="home-contact">What do you want to improve first?</h2><p>Tell us how you sell today and where you need help.</p></div>
          <div className={styles.actions}>
            <Link className="primary" href="/contact/">Contact Arcetrix <Arrow /></Link>
            <Link className={styles.textLink} href="/pricing/">View pricing <Arrow /></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
