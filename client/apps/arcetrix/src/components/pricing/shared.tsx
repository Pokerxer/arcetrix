import styles from "./plan-cards.module.css";

type InclusionsProps = {
  label: string;
  items: readonly string[];
  /** "check" renders an inclusion checklist; "caps" renders plain limit lines. */
  variant?: "check" | "caps";
};

/**
 * A labelled list inside a plan card. Figures and wording come straight from the
 * content files — this component only presents them.
 */
export function Inclusions({ label, items, variant = "check" }: InclusionsProps) {
  return (
    <div className={styles.cardGroup}>
      <p className={styles.cardGroupLabel}>{label}</p>
      <ul className={variant === "caps" ? styles.capsList : styles.inclusions}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
