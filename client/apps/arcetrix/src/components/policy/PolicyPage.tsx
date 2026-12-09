import type { ReactNode } from "react";
import Link from "next/link";
import { CONTACT_EMAIL, SiteFooter, SiteHeader, mailto } from "@/components/site-chrome";
import styles from "./policy.module.css";

export type PolicySection = { id: string; title: string; body: ReactNode };

function IndexList({ sections }: { sections: PolicySection[] }) {
  return (
    <ol className={styles.indexList}>
      {sections.map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}
    </ol>
  );
}

export default function PolicyPage({ title, intro, sections }: { title: string; intro: string; sections: PolicySection[] }) {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main" className="plain-headings">
        <header className={`band ${styles.hero}`}>
          <h1>{title}</h1>
          <p>{intro}</p>
        </header>
        <div className={styles.layout}>
          <aside className={styles.index} aria-label="On this page">
            <div className={styles.indexPanel}>
              <p className={styles.indexTitle}>On this page</p>
              <IndexList sections={sections} />
            </div>
            <details className={styles.indexFold}>
              <summary>On this page</summary>
              <IndexList sections={sections} />
            </details>
          </aside>
          <div className={styles.content}>
            {sections.map(({ id, title, body }) => (
              <section id={id} key={id}>
                <h2>{title}</h2>
                {body}
              </section>
            ))}
            <section className={styles.contact}>
              <h2>Questions for Arcetrix?</h2>
              <p>Write to <a href={mailto(title)}>{CONTACT_EMAIL}</a> or use the <Link href="/contact/">contact page</Link>.</p>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
