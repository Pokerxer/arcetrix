"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Box, Pause, Play } from "lucide-react";
import Link from "next/link";
import HeroPoster from "./HeroPoster";
import { ARIA_DESCRIPTION, LABELS, project, toPercent, type LabelId } from "./hero-layout";
import type { mountHeroScene } from "./hero-scene";
import styles from "./hero-art.module.css";

export default function HeroArt() {
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<Partial<Record<LabelId, HTMLAnchorElement | null>>>({});
  const scene = useRef<ReturnType<typeof mountHeroScene>>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const element = stage.current;
    const surface = canvas.current;
    if (!element || !surface) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function load() {
      if (!element || !surface || motion.matches || scene.current) return;
      void import("./hero-scene").then(({ mountHeroScene }) => {
        if (!cancelled && !motion.matches && !scene.current) {
          scene.current = mountHeroScene(surface, element, labels.current, setReady);
        }
      }).catch(() => { if (!cancelled) setReady(false); });
    }
    load();
    motion.addEventListener("change", load);
    return () => {
      cancelled = true;
      motion.removeEventListener("change", load);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  function toggleMotion() {
    scene.current?.setPaused(!paused);
    setPaused(!paused);
  }

  return (
    <figure className={styles.stage} ref={stage} data-renderer={ready ? "webgl" : "poster"}>
      <div className={styles.art}>
        <div role="img" aria-label={ARIA_DESCRIPTION}>
          <HeroPoster className={styles.poster} />
          <canvas ref={canvas} className={styles.canvas} />
        </div>
        {LABELS.map(label => {
          const [left, top] = toPercent(project(label.anchor));
          return (
            <Link
              href={label.href} key={label.id}
              ref={element => { labels.current[label.id] = element; }}
              className={styles.label} data-kind={label.id} data-placement={label.placement}
              style={{ left: `${left}%`, top: `${top}%` }}
            >
              {label.title}<ArrowUpRight aria-hidden size={14} />
            </Link>
          );
        })}
      </div>
      <figcaption className={styles.caption}>
        <span><Box size={16} aria-hidden />Orders in</span>
        <span><i />Stock updates out</span>
        {ready && (
          <button type="button" onClick={toggleMotion} aria-label={paused ? "Play animation" : "Pause animation"}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
