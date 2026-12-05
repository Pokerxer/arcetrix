import { PiCheck } from "react-icons/pi";
import { type CoreModule } from "@/content/core";
import { CoreScreen } from "./FeatureSections";
import styles from "./core-feature.module.css";

// One module row on a feature page: numbered header, text left, masked
// screenshot right (alternating on odd rows), caption stating what you do
// on that screen. Anchors stay `#module-<id>`.
export default function ModuleRow({ module, groupLabel, index }: { module: CoreModule; groupLabel: string; index: number }) {
  const Icon = module.icon;
  return (
    <article
      className={`${styles.module} ${index % 2 === 1 ? styles.reversed : ""}`}
      id={`module-${module.id}`}
      aria-labelledby={`title-${module.id}`}
    >
      <div className={styles.moduleText}>
        <p className={styles.moduleIndex}>
          <span className={styles.moduleNum} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          <span className={styles.moduleKicker}>{groupLabel}</span>
        </p>
        <Icon className={styles.moduleIcon} size={27} aria-hidden />
        <h2 id={`title-${module.id}`}>{module.name}</h2>
        <p className={styles.moduleTagline}>{module.tagline}</p>
        <p>{module.description}</p>
        <ul>
          {module.bullets.map(({ text, benefit }) => (
            <li key={text}><PiCheck size={17} aria-hidden="true" /><div><strong>{text}</strong><p>{benefit}</p></div></li>
          ))}
        </ul>
      </div>
      <CoreScreen screenshot={module.screenshot} alt={`${module.name} workspace in Arcetrix Core`} caption={module.screenCaption} />
    </article>
  );
}
