import Link from "next/link";
import { PiArrowLeft, PiArrowUpRight } from "react-icons/pi";
import { CORE_CONNECTIONS, CORE_GROUPS, CORE_MODULES } from "@/content/core";
import JumpNav from "./JumpNav";
import ModuleRow from "./ModuleRow";
import { CORE_CONTACT, CORE_PRICING } from "./FeatureSections";
import { SiteFooter, SiteHeader } from "../site-chrome";
import styles from "./core-marketing.module.css";
import featureStyles from "./core-feature.module.css";

export function CoreFeaturePage({ group }: { group: (typeof CORE_GROUPS)[number] }) {
  const modules = CORE_MODULES.filter((module) => module.group === group.id);
  // Modules from other groups that this group works with (tasks/odoo-insights.md, pattern 4).
  const connections = CORE_CONNECTIONS[group.id].flatMap(({ module: id, text }) => {
    const module = CORE_MODULES.find((m) => m.id === id);
    return module && module.group !== group.id ? [{ module, text }] : [];
  });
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
              <Link href={CORE_CONTACT} className={`${styles.primary} ${styles.primaryInverse}`}>Book a Core demo</Link>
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
        <section className={featureStyles.connected} aria-labelledby="core-connected">
          <h2 id="core-connected">Connected across Core</h2>
          <p>{group.eyebrow} shares its records with the rest of your workspace, so you add modules as you grow.</p>
          <ul>
            {connections.map(({ module, text }) => {
              const Icon = module.icon;
              return (
                <li key={module.id}>
                  <Link href={`/core/features/${module.group}/#module-${module.id}`}>
                    <Icon size={24} aria-hidden />
                    <strong>{module.name}</strong>
                    <span>{text}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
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
