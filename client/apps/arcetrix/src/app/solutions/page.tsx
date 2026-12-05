import type { Metadata } from "next";
import Link from "next/link";
import { Armchair, Boxes, Store, Wine } from "lucide-react";
import { Arrow, SiteFooter, SiteHeader } from "@/components/site-chrome";
import landing from "@/components/landing/landing.module.css";
import styles from "@/components/landing/solutions.module.css";
import { BUSINESS_SOLUTIONS } from "@/content/business-solutions";

export const metadata: Metadata = {
  title: "Solutions for retailers, wholesalers and showrooms | Arcetrix",
  description: "See how retailers, wholesalers, showrooms and beverage businesses use Arcetrix Core, managed websites and DrinksHarbour.",
  alternates: { canonical: "/solutions/" },
};

const icons = { retail: Store, wholesale: Boxes, showrooms: Armchair, beverage: Wine } as const;

type SolutionId = (typeof BUSINESS_SOLUTIONS)[number]["id"];

/** Row rhythm: every second row flips intro/detail onto an accent sheet; showrooms widens the detail column. */
const rowClasses: Record<SolutionId, string> = {
  retail: styles.solution,
  wholesale: `${styles.solution} ${styles.sheet} ${styles.flip}`,
  showrooms: `${styles.solution} ${styles.wideDetail}`,
  beverage: `${styles.solution} ${styles.sheet} ${styles.flip}`,
};

export default function SolutionsPage() {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main">
        <div className="band">
          <section className={landing.solutionsHero} aria-labelledby="solutions-title">
            <div>
              <p className={landing.kicker}>Arcetrix solutions</p>
              <h1 id="solutions-title">Software and websites for how you sell</h1>
              <p>Find a workflow for your shop, wholesale operation, showroom or beverage business.</p>
            </div>
            <ul className={styles.jumpCards} aria-label="Business types">
              {BUSINESS_SOLUTIONS.map(({ id, name, outcome }) => {
                const Icon = icons[id];
                return (
                  <li key={id}>
                    <a href={`#${id}`}>
                      <span className={styles.jumpIcon}><Icon size={20} strokeWidth={1.6} aria-hidden="true" /></span>
                      <span className={styles.jumpText}><strong>{name}</strong><small>{outcome}</small></span>
                      <span className={styles.jumpArrow} aria-hidden="true"><Arrow /></span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {BUSINESS_SOLUTIONS.map(({ id, name, heading, intro, steps, example, href, action }) => {
          const Icon = icons[id];
          return (
            <section id={id} key={id} className={rowClasses[id]} aria-labelledby={`${id}-title`}>
              <div className={styles.intro}>
                <span className={styles.typeIcon}><Icon size={24} strokeWidth={1.45} aria-hidden="true" /></span>
                <p className={landing.kicker}>{name}</p>
                <h2 id={`${id}-title`}>{heading}</h2>
                <p>{intro}</p>
                <Link className={`${landing.textLink} ${styles.rowLink}`} href={href}>{action} <Arrow /></Link>
              </div>
              <div className={styles.detail}>
                <ol className={styles.steps}>
                  {steps.map(([title, copy]) => (
                    <li key={title}><div><h3>{title}</h3><p>{copy}</p></div></li>
                  ))}
                </ol>
                <p className={styles.practice}><strong>In practice</strong> {example}</p>
              </div>
            </section>
          );
        })}

        <div className={`band ${styles.closingWrap}`}>
          <section className={styles.closing} aria-labelledby="solutions-contact">
            <div><h2 id="solutions-contact">Discuss your workflow</h2><p>Tell us what you sell, how orders reach you and where your team needs a better process.</p></div>
            <div className={landing.actions}>
              <Link className="primary" href="/contact/">Talk to Arcetrix <Arrow /></Link>
              <Link className={landing.textLink} href="/pricing/">Compare pricing <Arrow /></Link>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
