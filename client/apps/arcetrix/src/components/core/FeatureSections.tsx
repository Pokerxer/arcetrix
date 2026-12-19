import Image from "next/image";
import Link from "next/link";
import { PiArrowUpRight, PiChartLine, PiPackage, PiStorefront, PiUsers } from "react-icons/pi";
import { CORE_GROUPS, CORE_MODULES } from "@/content/core";
import styles from "./core-marketing.module.css";
import featureStyles from "./core-feature.module.css";

const previews = { sell: "pos", stock: "inventory", money: "analytics", people: "employees" } as const;
const groupIcons = { sell: PiStorefront, stock: PiPackage, money: PiChartLine, people: PiUsers };

export const CORE_CONTACT = "/contact/?interest=core";
export const CORE_PRICING = "/pricing/#core";

// Masked Core screenshot in a window frame. Eager only for the above-the-fold
// hero image; everything below the fold stays lazy. Sizes mirrors the text/
// screen split of the layouts that use it.
export function CoreScreen({ screenshot, alt, eager = false, sizes, caption }: {
  screenshot: string; alt: string; eager?: boolean; sizes?: string; caption?: string;
}) {
  return (
    <figure className={styles.screen}>
      <div aria-hidden="true"><span /><span /><span /> Arcetrix Core</div>
      <Image src={screenshot} alt={alt} width={1440} height={810}
        loading={eager ? "eager" : "lazy"}
        sizes={sizes ?? "(min-width: 760px) 52vw, 100vw"} />
      {caption ? <figcaption className={styles.screenCaption}>{caption}</figcaption> : null}
    </figure>
  );
}

export function CoreFeatureDirectory() {
  return (
    <section id="modules" className={styles.section} aria-labelledby="core-modules">
      <header className={styles.sectionHeading}>
        <p className={styles.eyebrow}>Feature directory</p>
        <h2 id="core-modules">Find the tools your team uses</h2>
        <p>Choose a business area or open a specific module to see its screen and how it works.</p>
        <p><Link className={featureStyles.allApps} href="/core/apps/">See all {CORE_MODULES.length} apps on one page<PiArrowUpRight size={16} aria-hidden="true" /></Link></p>
      </header>
      <div className={featureStyles.features}>
        {CORE_GROUPS.map(({ id, eyebrow, title, intro }) => {
          const Icon = groupIcons[id];
          const modules = CORE_MODULES.filter((module) => module.group === id);
          const href = `/core/features/${id}/`;
          return (
            <article key={id} id={`group-${id}`} className={featureStyles.featureCard}>
              <Link href={href} className={featureStyles.preview} aria-label={`Explore ${eyebrow}`}>
                <Image src={`/core/screenshots/${previews[id]}.png`} alt="" width={1440} height={810} />
              </Link>
              <h3><Link href={href}><Icon size={21} aria-hidden="true" />{eyebrow}<PiArrowUpRight size={18} aria-hidden="true" /></Link></h3>
              <p className={featureStyles.cardCount}>{modules.length} screens</p>
              <p>{title}. {intro}</p>
              <ul>
                {modules.map((module) => (
                  <li key={module.id} id={`module-${module.id}`}>
                    <Link href={`${href}#module-${module.id}`}>{module.name}</Link>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
