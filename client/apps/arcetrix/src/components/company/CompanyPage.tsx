import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import styles from "./company.module.css";

export function CompanyPage({ children }: { children: ReactNode }) {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main" className={styles.page}>{children}</main>
      <SiteFooter />
    </div>
  );
}
