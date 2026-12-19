import type { Metadata } from "next";
import Link from "next/link";
import { PiArrowLeft, PiArrowUpRight } from "react-icons/pi";
import { CORE_FROM_PRICE, CORE_GROUPS, CORE_MODULES, CORE_TRIAL_DAYS } from "@/content/core";
import { CORE_FROM_PRICE_USD, formatUsdList } from "@/content/international-pricing";
import { formatNaira } from "@/content/website-pricing";
import { RegionPrice } from "@/components/region/RegionPrice";
import { CORE_CONTACT, CORE_PRICING } from "@/components/core/FeatureSections";
import Reveal from "@/components/core/Reveal";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import styles from "@/components/core/core-marketing.module.css";
import home from "@/components/landing/home.module.css";
import apps from "./apps.module.css";
import { pageMetadata } from "@/lib/seo";

// All Core apps on one page, one section per CORE_GROUPS entry (layout pattern from
// odoo.com/page/all-apps; see tasks/odoo-insights.md). Every name and tagline comes from
// CORE_MODULES — write no new claims here.
export const metadata: Metadata = pageMetadata({
  title: "All Arcetrix Core Apps: POS, Inventory, Accounting & HR",
  description: `Browse all ${CORE_MODULES.length} Arcetrix Core apps for point of sale, inventory, purchasing, invoicing, accounting and staff, sharing one workspace and one stock.`,
  path: "/core/apps/",
});

export default async function Page() {
  return (
    <div className={`shell core-page ${styles.page}`} id="top">
      <SiteHeader />
      <main id="main">
        <div className="band">
          <header className={styles.featureHero}>
            <Link className={styles.back} href="/core/"><PiArrowLeft aria-hidden="true" /> Arcetrix Core</Link>
            <p className={styles.kicker}>Arcetrix Core · All apps</p>
            <h1>Every Core app, <span className={home.marker}>one workspace</span></h1>
            <p className={styles.heroIntro}>
              {CORE_MODULES.length} modules share the same products, customers and stock, so nothing is typed twice.
            </p>
          </header>
        </div>

        <div className={apps.groups}>
          {CORE_GROUPS.map((group) => {
            const modules = CORE_MODULES.filter((m) => m.group === group.id);
            return (
              <Reveal key={group.id}>
                <section className={apps.group} data-group={group.id} aria-labelledby={`apps-${group.id}`}>
                  <div className={apps.groupHead}>
                    <h2 id={`apps-${group.id}`}>{group.eyebrow}</h2>
                    <p>{group.title}.</p>
                    <Link className={apps.groupLink} href={`/core/features/${group.id}/`}>
                      All {group.eyebrow.toLowerCase()} features <PiArrowUpRight aria-hidden="true" />
                    </Link>
                  </div>
                  <ul className={apps.grid}>
                    {modules.map(({ id, name, tagline, icon: Icon }) => (
                      <li key={id}>
                        <Link className={apps.card} href={`/core/features/${group.id}/#module-${id}`}>
                          <span className={apps.icon}><Icon size={26} aria-hidden /></span>
                          <span className={apps.text}>
                            <strong>{name}</strong>
                            <span>{tagline}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              </Reveal>
            );
          })}
        </div>

        <div className="band">
          <section className={styles.compare} aria-labelledby="apps-cta">
            <div>
              <h2 id="apps-cta">Find the right Core plan</h2>
              <p>
                Core plans start at <strong><RegionPrice intl={formatUsdList(CORE_FROM_PRICE_USD)} ng={formatNaira(CORE_FROM_PRICE)} /> per workspace each month</strong>, and eligible new workspaces get a{" "}
                {CORE_TRIAL_DAYS}-day trial.
              </p>
            </div>
            <div className={styles.actions}>
              <Link href={CORE_PRICING} className={`${styles.primary} ${styles.primaryInverse}`}>Compare Core plans</Link>
              <Link href={CORE_CONTACT} className={`${styles.secondary} ${styles.secondaryGhost}`}>Book a Core demo</Link>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
