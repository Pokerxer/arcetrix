import styles from "./plan-cards.module.css";

export type GuideItem = {
  body: string;
  /** Optional answer chip, e.g. the plan name this situation maps to. */
  answer?: string;
};

/**
 * "How to choose" strip shown at the top of each pricing section.
 * Non-interactive guidance; the answers point at plan cards below.
 */
export function ChooseGuide({ title, items }: { title: string; items: readonly GuideItem[] }) {
  return (
    <div className={styles.guide}>
      <div className={styles.guideHead}>
        <h3>{title}</h3>
      </div>
      <ul className={styles.guideItems}>
        {items.map((item) => (
          <li key={item.body}>
            <p>{item.body}</p>
            {item.answer ? <span className={styles.guideAnswer}>{item.answer}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
