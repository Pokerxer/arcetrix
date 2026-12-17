import type { ReactNode } from "react";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import styles from "./checkout.module.css";

export default function CheckoutFrame({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main" className="plain-headings">
        <div className={`band ${styles.hero} ${styles.utilityHero}`}>
          <Link className={styles.back} href="/pricing/#websites">← Website pricing</Link>
          <p className={styles.kicker}>Website deposits</p>
          <h1>{title}</h1>
          <p>{intro}</p>
        </div>
        <div className={styles.body}>{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
