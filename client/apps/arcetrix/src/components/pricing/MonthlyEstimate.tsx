"use client";

import { useState } from "react";
import { formatUsdList } from "@/content/international-pricing";
import { formatNaira } from "@/content/website-pricing";
import { RegionPrice } from "@/components/region/RegionPrice";
import styles from "./pricing.module.css";

type Price = { usd: number; ngn: number };
type Options = {
  plans: (Price & { name: string })[];
  websites: { name: string; build: Price; care: Price }[];
};

function Amount({ usd, ngn }: Price) {
  return <RegionPrice intl={formatUsdList(usd)} ng={formatNaira(ngn)} />;
}

export function MonthlyEstimate({ plans, websites }: Options) {
  const [core, setCore] = useState(0);
  const [site, setSite] = useState(0);
  const plan = plans[core];
  const { care, build } = websites[site];

  return (
    <section className={styles.estimate} aria-labelledby="estimate-heading">
      <div>
        <h3 id="estimate-heading">What will I pay each month?</h3>
        <p>Combine a Core plan with website care. If you already pay for Core, only the care fee is new.</p>
        <div className={styles.options}>
          <label>Core plan
            <select value={core} onChange={e => setCore(Number(e.currentTarget.value))}>
              {plans.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
            </select>
          </label>
          <label>Website package
            <select value={site} onChange={e => setSite(Number(e.currentTarget.value))}>
              {websites.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
            </select>
          </label>
        </div>
      </div>
      <div className={styles.total} aria-live="polite" aria-atomic="true">
        <p><Amount {...plan} /> Core + <Amount {...care} /> care</p>
        <strong><Amount usd={plan.usd + care.usd} ngn={plan.ngn + care.ngn} /> <small>/ month</small></strong>
        <p>Separate one-time build of <Amount {...build} />. Excludes add-ons, taxes and third-party fees.</p>
      </div>
    </section>
  );
}
