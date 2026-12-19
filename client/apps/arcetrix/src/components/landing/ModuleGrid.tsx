import Link from "next/link";
import { CORE_FROM_PRICE, CORE_GROUPS, CORE_MODULES } from "@/content/core";
import { CORE_FROM_PRICE_USD, formatUsdList } from "@/content/international-pricing";
import { formatNaira } from "@/content/website-pricing";
import { RegionPrice } from "@/components/region/RegionPrice";
import { Arrow } from "@/components/site-chrome";
import styles from "@/components/landing/landing.module.css";
import home from "@/components/landing/home.module.css";

// Every Core module as a clickable tile, grouped by feature page (tasks/odoo-insights.md,
// pattern 3). Tiles come from CORE_MODULES so the grid can never list a module the
// feature pages don't have.
export default async function ModuleGrid() {
  return (
    <section id="modules" className={styles.section} aria-labelledby="modules-title">
      <div className={styles.sectionHeading}>
        <h2 id="modules-title">POS, inventory, accounting and HR in one workspace</h2>
        <p>
          {CORE_MODULES.length} modules share the same products, customers and stock, so nothing is typed twice.
          Core plans start at <RegionPrice intl={formatUsdList(CORE_FROM_PRICE_USD)} ng={formatNaira(CORE_FROM_PRICE)} /> per workspace each month.
        </p>
      </div>
      <div className={home.moduleGroups}>
        {CORE_GROUPS.map((group) => (
          <div key={group.id} className={home.moduleGroup} data-group={group.id}>
            <h3><Link href={`/core/features/${group.id}/`}>{group.eyebrow} <Arrow /></Link></h3>
            <ul>
              {CORE_MODULES.filter((m) => m.group === group.id).map(({ id, name, icon: Icon }) => (
                <li key={id}>
                  <Link className={home.moduleTile} href={`/core/features/${group.id}/#module-${id}`}>
                    <span className={home.moduleIcon}><Icon size={22} aria-hidden /></span>
                    <span>{name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className={home.moduleMore}>
        <a className={styles.textLink} href="/contact/?interest=core" data-contact="demo" data-source="home-modules">Book a Core demo <Arrow /></a>
        <Link className={styles.textLink} href="/pricing/#core">Compare Core plans <Arrow /></Link>
        <Link className={styles.textLink} href="/core/apps/">See all {CORE_MODULES.length} apps <Arrow /></Link>
      </p>
    </section>
  );
}
