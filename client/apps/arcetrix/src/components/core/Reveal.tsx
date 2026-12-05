"use client";
// Fade/slide-in on scroll, ported from the storefront's RevealOnScroll
// (client/apps/platform/src/app/vendors/register/components/RevealOnScroll.tsx).
// CSS: the "Core page" block in src/app/globals.css. Reduced motion shows content at once.
import { useEffect, useRef, useState, type ReactNode } from "react";

type Direction = "up" | "left" | "right";

export default function Reveal({ children, direction = "up", delay = 0, className = "" }: {
  children: ReactNode; direction?: Direction; delay?: number; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0.1, rootMargin: "0px 0px -60px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} data-reveal={direction} className={`${visible ? "is-visible " : ""}${className}`}
    style={delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</div>;
}
