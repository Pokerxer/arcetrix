import Link from "next/link";
import { PiArrowUpRight, PiCaretDown } from "react-icons/pi";
import { CORE_FAQS } from "@/content/core";
import { CORE_CONTACT } from "./FeatureSections";
import { whatsapp } from "../site-chrome";
import styles from "./core-marketing.module.css";

export function CoreFaq() {
  return (
    <section id="questions" className={styles.faq} aria-labelledby="core-questions">
      <aside>
        <p className={styles.eyebrow}>FAQ</p>
        <h2 id="core-questions">Common questions about Core</h2>
      </aside>
      <div>
        {CORE_FAQS.map(({ question, answer }, index) => (
          <details key={question}>
            <summary>
              <span className={styles.faqNum} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <span className={styles.faqQ}>{question}</span>
              <PiCaretDown aria-hidden="true" />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

// Final CTA sits on a full-bleed `.band`; the band tokens invert the buttons.
export function CoreCompare() {
  return (
    <div className="band">
      <section className={styles.compare} aria-labelledby="core-next">
        <div>
          <h2 id="core-next">See Core with your own workflow in mind.</h2>
          <p>Bring a stock, sales or reporting question to the demo, wherever your business is based.</p>
        </div>
        <div className={styles.actions}>
          <a className={`${styles.primary} ${styles.primaryInverse}`} href={CORE_CONTACT} data-contact="demo">Book a Core demo</a>
          <a className={`${styles.secondary} ${styles.secondaryGhost}`} href={whatsapp("Hello Arcetrix, I would like to discuss Arcetrix Core.")}>Chat on WhatsApp</a>
        </div>
      </section>
    </div>
  );
}
