import Image from "next/image";
import Link from "next/link";
import { Arrow } from "@/components/site-chrome";
import { CORE_MODULES } from "@/content/core";
import styles from "@/components/landing/landing.module.css";
import home from "@/components/landing/home.module.css";

// Real evidence for the homepage: masked captures that already live in
// public/core/screenshots (see context/site-structure.md). Captions describe what
// each screen does — no metrics, no testimonials, nothing invented.
interface ProofScreen {
  file: string;
  module: string;
  featurePage: string;
  kicker: string;
  caption: string;
  alt: string;
  linkLabel: string;
}

const FEATURED: ProofScreen = {
  file: "/core/screenshots/ecommerce.png",
  module: "channels",
  featurePage: "sell",
  kicker: "Online",
  caption: "Your website and DrinksHarbour orders arrive in Core alongside shop sales, each recorded by its channel.",
  alt: "Arcetrix Core online channels screen listing orders from a website and the DrinksHarbour marketplace",
  linkLabel: "See online channels in Core",
};

const SCREENS: ProofScreen[] = [
  {
    file: "/core/screenshots/pos.png",
    module: "pos",
    featurePage: "sell",
    kicker: "At the counter",
    caption: "The point-of-sale screen staff sell from in the shop: product grid, basket and checkout in one view.",
    alt: "Arcetrix Core point-of-sale screen with a product grid and checkout panel",
    linkLabel: "See the POS screen",
  },
  {
    file: "/core/screenshots/inventory.png",
    module: "inventory",
    featurePage: "stock",
    kicker: "In the warehouse",
    caption: "Inventory keeps quantities by shop and warehouse, with movements and low stock visible per location.",
    alt: "Arcetrix Core inventory screen showing stock quantities by location",
    linkLabel: "See inventory in Core",
  },
  {
    file: "/core/screenshots/invoice.png",
    module: "invoice",
    featurePage: "money",
    kicker: "In the back office",
    caption: "Invoicing tracks who has paid and who owes, built from the same orders every channel creates.",
    alt: "Arcetrix Core invoicing screen listing invoices and payment statuses",
    linkLabel: "See invoicing in Core",
  },
];

function ScreenCard({ screen, featured }: { screen: ProofScreen; featured?: boolean }) {
  const href = `/core/features/${screen.featurePage}/#module-${screen.module}`;
  return (
    <figure className={`${home.proofCard} ${featured ? home.proofFeatured : ""}`}>
      <div className={home.proofBar} aria-hidden="true">
        <span /><span /><span /> Arcetrix Core
      </div>
      <Image
        src={screen.file}
        alt={screen.alt}
        width={1440}
        height={810}
        sizes={featured ? "(max-width: 900px) 92vw, 62vw" : "(max-width: 900px) 92vw, 30vw"}
      />
      <figcaption className={home.proofBody}>
        <p className={styles.kicker}>{screen.kicker}</p>
        <p>{screen.caption}</p>
        <Link className={styles.textLink} href={href}>{screen.linkLabel} <Arrow /></Link>
      </figcaption>
    </figure>
  );
}

export default function ProofScreens() {
  return (
    <section id="proof" className={styles.section} aria-labelledby="proof-title">
      <div className={styles.sectionHeading}>
        <h2 id="proof-title">See the screens your staff will use</h2>
        <p>Real Core screens, with names, prices and customer details masked.</p>
      </div>
      <div className={home.proofGrid}>
        <ScreenCard screen={FEATURED} featured />
        <aside className={home.proofAside}>
          <h3>{CORE_MODULES.length} modules, one login</h3>
          <p>Walk through selling, stock, money and staff screen by screen, or book a demo and we’ll show you Core with your own products and locations.</p>
          <div className={home.proofLinks}>
            <a className="primary" href="/contact/?interest=core" data-contact="demo" data-source="home-proof">Book a Core demo <Arrow /></a>
            <Link className={styles.textLink} href="/core/">Browse all Core screens <Arrow /></Link>
          </div>
        </aside>
        {SCREENS.map((screen) => <ScreenCard key={screen.file} screen={screen} />)}
      </div>
    </section>
  );
}
