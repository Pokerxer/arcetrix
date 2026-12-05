import { PiArrowDown, PiArrowUpRight } from "react-icons/pi";
import { CORE_FACTS } from "@/content/core";
import { CORE_CONTACT, CoreScreen } from "./FeatureSections";
import styles from "./core-marketing.module.css";

// Hero band for /core: workspace screenshot + demo CTA, with a quiet static
// facts strip (CORE_FACTS) along the bottom of the band.
export default function CoreHero() {
  return (
    <div className="band">
      <section className={styles.hero} aria-labelledby="core-title">
        <div>
          <p className={styles.kicker}>Arcetrix Core</p>
          <h1 id="core-title">Run stock, sales and staff from one workspace.</h1>
          <p className={styles.heroIntro}>For retailers, wholesalers and showrooms that need their shops, warehouses and online orders to work together.</p>
          <div className={styles.actions}>
            <a className={`${styles.primary} ${styles.primaryInverse}`} href={CORE_CONTACT} data-contact="demo">Request a Core demo <PiArrowUpRight aria-hidden="true" /></a>
            <a className={`${styles.secondary} ${styles.secondaryGhost}`} href="#modules">Explore features <PiArrowDown aria-hidden="true" /></a>
          </div>
        </div>
        <CoreScreen eager screenshot="/core/screenshots/inventory.png" alt="Arcetrix Core inventory table with stock information and filters" />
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
