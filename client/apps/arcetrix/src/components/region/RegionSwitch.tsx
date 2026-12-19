"use client";

import { useEffect, useState } from "react";
import { REGION_STORAGE_KEY, type Region } from "./region";
import styles from "./region-switch.module.css";

const OPTIONS: { value: Region; label: string }[] = [
  { value: "international", label: "International (USD)" },
  { value: "ng", label: "Nigeria (NGN)" },
];

/** "Show prices for" toggle. The boot script in layout.tsx has already applied the region. */
export function RegionSwitch() {
  const [region, setRegion] = useState<Region>("international");

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setRegion(root.dataset.region === "ng" ? "ng" : "international");
    sync();
    // Several switches can be on one page; keep them all in step.
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-region"] });
    return () => observer.disconnect();
  }, []);

  function choose(next: Region) {
    const url = new URL(window.location.href);
    url.searchParams.set("region", next);
    window.history.replaceState(null, "", url);
    setRegion(next);
    document.documentElement.dataset.region = next;
    try { localStorage.setItem(REGION_STORAGE_KEY, next); } catch {}
  }

  return (
    <div className={styles.switch} role="group" aria-label="Show prices for">
      <span className={styles.label}>Show prices for</span>
      {OPTIONS.map(({ value, label }) => (
        <button key={value} type="button" aria-pressed={region === value} onClick={() => choose(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}
