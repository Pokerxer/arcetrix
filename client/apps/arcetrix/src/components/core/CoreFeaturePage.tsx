import Link from "next/link";
import { PiArrowLeft, PiArrowUpRight } from "react-icons/pi";
import { CORE_GROUPS, CORE_MODULES } from "@/content/core";
import JumpNav from "./JumpNav";
import ModuleRow from "./ModuleRow";
import { CORE_CONTACT, CORE_PRICING } from "./FeatureSections";
import { SiteFooter, SiteHeader } from "../site-chrome";
import styles from "./core-marketing.module.css";
import featureStyles from "./core-feature.module.css";

export function CoreFeaturePage({ group }: { group: (typeof CORE_GROUPS)[number] }) {
  const modules = CORE_MODULES.filter((module) => module.group === group.id);
  return (
    <div className={`shell core-page ${styles.page}`} id="top">
      <SiteHeader />
      <main id="main">
        <div className="band">
          <header className={styles.featureHero}>
            <Link className={styles.back} href="/core/#modules"><PiArrowLeft aria-hidden="true" /> Arcetrix Core features</Link>
            <p className={styles.kicker}>Arcetrix Core · {group.eyebrow}</p>
            <h1>{group.eyebrow}</h1>
            <p className={styles.heroIntro}>{group.title}. {group.intro}</p>
            <div className={styles.actions}>
              <Link href={CORE_CONTACT} className={`${styles.primary} ${styles.primaryInverse}`}>Request a Core demo</Link>
            </div>
          </header>
        </div>
        <JumpNav
          items={modules.map(({ id, name }) => ({ href: `#module-${id}`, label: name }))}
          ariaLabel={`Explore ${group.eyebrow.toLowerCase()} modules`}
        />
        <div className={featureStyles.moduleList}>
          {modules.map((module, index) => (
            <ModuleRow key={module.id} module={module} groupLabel={group.eyebrow} index={index} />
          ))}
        </div>
        <div className="band">
          <section className={styles.compare} aria-labelledby="core-compare">
            <div>
              <h2 id="core-compare">Find the right fit for your business</h2>
              <p>Compare Core plans for your products, staff and locations.</p>
            </div>
            <div className={styles.actions}>
              <Link href={CORE_PRICING} className={`${styles.primary} ${styles.primaryInverse}`}>Compare Core plans</Link>
              <Link href="/core/#modules" className={`${styles.secondary} ${styles.secondaryGhost}`}>Browse all features</Link>
            </div>
          </section>
        </div>
        <nav className={featureStyles.otherGroups} aria-label="Other Core feature groups">
          {CORE_GROUPS.filter(({ id }) => id !== group.id).map(({ id, eyebrow }) => (
            <Link key={id} href={`/core/features/${id}/`}>{eyebrow}<PiArrowUpRight aria-hidden="true" /></Link>
          ))}
        </nav>
      </main>
      <SiteFooter />
    </div>
  );
}
