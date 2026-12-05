import Image from "next/image";
import styles from "./website-preview.module.css";

const showcaseTiles = ["", "", ""] as const;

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
            {showcaseTiles.map((_, index) => (
              <div key={index} className={styles.tile}>
                <span className={styles.tileArt} />
                <span className={styles.tileLine} />
                <span className={`${styles.tileLine} ${styles.tileLineShort}`} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption>Illustrative furniture showroom design</figcaption>
    </figure>
  );
}
