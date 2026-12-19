import Image from "next/image";
import { Armchair, LampDesk, Sofa } from "lucide-react";
import styles from "./website-preview.module.css";

const showcaseTiles = [
  { label: "Lounge chairs", Icon: Armchair },
  { label: "Sofas", Icon: Sofa },
  { label: "Lighting", Icon: LampDesk },
];

export function WebsitePreview() {
  return (
    <figure className={styles.preview}>
      <div className={styles.browser} aria-hidden="true">
        <div className={styles.browserTop}>
          <span className={styles.browserDots}><i /><i /><i /></span>
          <span className={styles.browserUrl}>formandframe.example</span>
        </div>
        <div className={styles.browserPage}>
          <div className={styles.browserNav}>
            <strong>Form &amp; Frame</strong>
            <span>Catalogue&nbsp;&nbsp; Showroom</span>
          </div>
          <div className={styles.browserFeature}>
            <div>
              <strong>Furniture for the rooms you live in.</strong>
              <span>Explore the collection</span>
            </div>
            <Image
              src="/websites/showroom.jpg"
              alt=""
              fill
              sizes="(max-width: 790px) 88vw, 48vw"
              preload
            />
          </div>
          <div className={styles.browserTiles}>
            {showcaseTiles.map(({ label, Icon }) => (
              <div key={label} className={styles.tile}>
                <Icon aria-hidden size={30} strokeWidth={1.2} />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption>Illustrative furniture showroom design</figcaption>
    </figure>
  );
}
