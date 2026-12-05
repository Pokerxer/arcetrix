"use client";
// "On this page" jump nav with an active-section highlight, mirroring the
// SectionNav pattern in globals.css: aria-current="location" plus a 2px
// underline so the state is not colour alone. Nothing is highlighted before
// the first target scrolls into view.
import { useEffect, useState } from "react";
import styles from "./core-marketing.module.css";

export type JumpItem = { href: string; label: string };

export default function JumpNav({ items, ariaLabel }: { items: JumpItem[]; ariaLabel: string }) {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = items
      .map(({ href }) => document.getElementById(href.replace(/^#/, "")))
      .filter((el): el is HTMLElement => el !== null);
    if (!targets.length) return;
    const ratios = new Map<string, number>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
      }
      let best: string | null = null;
      let bestRatio = 0;
      for (const [id, ratio] of ratios) {
        if (ratio > bestRatio) { best = id; bestRatio = ratio; }
      }
      setCurrent(best);
    }, { rootMargin: "-30% 0px -55% 0px", threshold: [0, 0.2, 0.5, 1] });
    for (const target of targets) observer.observe(target);
    return () => observer.disconnect();
  }, [items]);

  return (
    <nav className={styles.jump} aria-label={ariaLabel}>
      {items.map(({ href, label }, index) => (
        <a key={href} href={href} aria-current={current === href.slice(1) ? "location" : undefined}>
          <span className={styles.jumpNum} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <span className={styles.jumpLabel}>{label}</span>
        </a>
      ))}
    </nav>
  );
}
