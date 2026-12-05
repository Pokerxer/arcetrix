"use client";

import { useEffect, useRef, useState } from "react";
import HeroPoster from "./HeroPoster";
import { ARIA_DESCRIPTION, LABELS, project, toPercent, type LabelId } from "./hero-layout";
import type { mountHeroScene } from "./hero-scene";
import styles from "./hero-art.module.css";

export default function HeroArt() {
  const stage = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<Partial<Record<LabelId, HTMLSpanElement | null>>>({});
  const scene = useRef<ReturnType<typeof mountHeroScene>>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const stageElement = stage.current;
    const canvasElement = canvas.current;
    if (!stageElement || !canvasElement) return;

    // Keep the static drawing visible while Three.js loads or if WebGL is unavailable.
    void import("./hero-scene")
      .then(({ mountHeroScene }) => {
        if (!cancelled) scene.current = mountHeroScene(canvasElement, stageElement, labels.current, setReady);
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });

    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  function toggleMotion() {
    const next = !paused;
    scene.current?.setPaused(next);
    setPaused(next);
  }

  return (
    <figure className={styles.stage} ref={stage} data-renderer={ready ? "webgl" : "poster"}>
      <div className={styles.art} role="img" aria-label={ARIA_DESCRIPTION}>
        <HeroPoster className={styles.poster} />
        <canvas ref={canvas} className={styles.canvas} />
        <div aria-hidden="true">
          {LABELS.map(label => {
            const [left, top] = toPercent(project(label.anchor));
            return (
              <span
                key={label.id}
                ref={element => { labels.current[label.id] = element; }}
                className={styles.label}
                data-kind={label.id === "core" ? "core" : "channel"}
                data-placement={label.placement}
                style={{ left: `${left}%`, top: `${top}%` }}
              >
                <b>{label.title}</b>
                <small>{label.note}</small>
              </span>
            );
          })}
        </div>
      </div>
      <figcaption className={styles.caption}>
        <span className={styles.key}><i className={styles.order} />Orders coming in</span>
        <span className={styles.key}><i className={styles.stock} />Stock updates going out</span>
        {ready && (
          <button className={styles.pause} type="button" onClick={toggleMotion}>
            {paused ? "Play animation" : "Pause animation"}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
