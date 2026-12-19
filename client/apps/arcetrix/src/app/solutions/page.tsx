import { PriceRange } from "@/components/pricing/Prices";
import { Showcase } from "@/components/showcase/Showcase";
import { sectors, solutionViews } from "@/components/showcase/views";
import hero from "@/components/showcase/product-hero.module.css";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Arrow, SiteFooter, SiteHeader } from "@/components/site-chrome";
import landing from "@/components/landing/landing.module.css";
import styles from "@/components/landing/solutions.module.css";
import { BUSINESS_SOLUTIONS } from "@/content/business-solutions";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Retail, Wholesale & Showroom Management Software | Arcetrix",
  description: "How retailers, wholesalers, showrooms and drinks businesses run POS, inventory, quotes and invoicing in Arcetrix Core, and sell online with a managed website.",
  path: "/solutions/",
});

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
          <section className={hero.layout} aria-labelledby="solutions-title">
            <div>
              <p className={landing.kicker}>Arcetrix solutions</p>
              <h1 id="solutions-title">Business software for <span>how you sell.</span></h1>
              <p>Choose your business type to see how Arcetrix Core handles a counter sale, a trade order, a showroom enquiry or a drinks delivery.</p>
              <div className={hero.actions}>
                <Link className="primary" href="/contact/?interest=core">Discuss your business <Arrow /></Link>
                <Link className="simple" href="/pricing/#core">Compare plans <Arrow /></Link>
              </div>
            </div>
            <Showcase name="solutions" legend="Choose your business type" views={solutionViews} initialScene="lounge" />
          </section>
        </div>
        <nav aria-label="Jump to a business type" className={styles.directory}>
          {BUSINESS_SOLUTIONS.map(({ id, name }) => {
            const Icon = sectors[id].icon;
            return <a key={id} href={`#${id}`}><Icon size={19} aria-hidden />{name}</a>;
          })}
        </nav>

        {BUSINESS_SOLUTIONS.map(({ id, name, heading, intro, steps, example, href, action }) => {
          return (
            <section id={id} key={id} className={rowClasses[id]} aria-labelledby={`${id}-title`}>
              <div className={styles.intro}>
                <Image className={styles.illustration} src={`/art/studio/${sectors[id].scene}.webp`} alt="" width={1280} height={896} />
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
            <div><h2 id="solutions-contact">Choose a plan for your business</h2><p>Standard Core plans cost <PriceRange item="core" /> per month. Tell us how many products, staff and locations you manage so we can help you choose.</p></div>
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
