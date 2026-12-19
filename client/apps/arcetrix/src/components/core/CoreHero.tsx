import { Showcase } from "@/components/showcase/Showcase";
import { coreViews } from "@/components/showcase/views";
import hero from "@/components/showcase/product-hero.module.css";
import { PiArrowDown, PiArrowUpRight } from "react-icons/pi";
import { CORE_FACTS } from "@/content/core";
import { CORE_CONTACT } from "./FeatureSections";
import styles from "./core-marketing.module.css";

export default function CoreHero() {
  return (
    <div className="band">
      <section className={hero.layout} aria-labelledby="core-title">
        <div>
          <p className={styles.kicker}>Arcetrix Core</p>
          <h1 id="core-title">Sales, stock and accounts. <span>One workspace.</span></h1>
          <p className={styles.heroIntro}>A sale at the till updates your inventory and accounts. Track orders, invoices and staff across your shops and warehouses in Arcetrix Core.</p>
          <div className={`${styles.actions} ${hero.actions}`}>
            <a className={`${styles.primary} ${styles.primaryInverse}`} href={CORE_CONTACT} data-contact="demo">Book a Core demo <PiArrowUpRight aria-hidden="true" /></a>
            <a className={`${styles.secondary} ${styles.secondaryGhost}`} href="#modules">Explore features <PiArrowDown aria-hidden="true" /></a>
          </div>
        </div>
        <Showcase name="core" legend="Explore Core tools" views={coreViews} />
      </section>
      <ul className={styles.facts}>
        {CORE_FACTS.map(({ value, label, icon: Icon }) => (
          <li key={label}>
            <Icon size={22} aria-hidden />
            <div><strong>{value}</strong><small>{label}</small></div>
          </li>
        ))}
      </ul>
    </div>
  );
}
