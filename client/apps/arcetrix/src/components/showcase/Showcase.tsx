import Image from "next/image";
import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import styles from "./showcase.module.css";

export type Scene = "counter" | "warehouse" | "reports" | "lounge" | "desktop" | "mobile" | "cellar" | "dispatch";

export interface View {
  scene: Scene;
  icon: LucideIcon;
  label: string;
  alt: string;
  caption: string;
  href?: string;
}

interface ShowcaseProps {
  name: string;
  legend: string;
  views: readonly View[];
  initialScene?: Scene;
}

// Only the chosen figure participates in the layout. Radios support keyboard
// and touch input before hydration. The illustrations are offline Three.js renders.
export function Showcase({ name, legend, views, initialScene }: ShowcaseProps) {
  const selected = Math.max(0, views.findIndex(view => view.scene === initialScene));
  return (
    <fieldset className={styles.viewer} data-showcase={name} style={{ gridTemplateColumns: `repeat(${views.length}, minmax(0, 1fr))` }}>
      <legend className="sr-only">{legend}</legend>
      {views.map(({ scene, icon: Icon, label, alt, caption, href }, index) => (
        <div className={styles.choice} key={scene}>
          <label>
            <input type="radio" name={name} value={scene} defaultChecked={index === selected} />
            <Icon size={17} strokeWidth={1.75} aria-hidden />
            {label}
          </label>
          <figure>
            <Image
              src={`/art/studio/${scene}.webp`} width={1280} height={896}
              alt={alt} preload={index === selected}
            />
            <figcaption>
              {href ? <Link href={href}>{caption}<ArrowRight size={16} aria-hidden /></Link> : caption}
            </figcaption>
          </figure>
        </div>
      ))}
    </fieldset>
  );
}
