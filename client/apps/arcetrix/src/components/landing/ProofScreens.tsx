import Image from "next/image";
import Link from "next/link";
import { Boxes, Globe, Monitor, ReceiptText } from "lucide-react";
import { Arrow } from "@/components/site-chrome";
import styles from "./proof.module.css";

const screens = [
  {
    name: "Point of sale", icon: Monitor, file: "pos", path: "sell/#module-pos",
    alt: "Core till with a product grid, basket and checkout panel",
    caption: "Add products to the basket, take payment and record the sale against the right shop.",
  },
  {
    name: "Inventory", icon: Boxes, file: "inventory", path: "stock/#module-inventory",
    alt: "Core inventory table showing quantities by location",
    caption: "Check quantities by shop or warehouse, review stock movements and spot low stock.",
  },
  {
    name: "Online orders", icon: Globe, file: "ecommerce", path: "sell/#module-channels",
    alt: "Core order list for connected websites and marketplace channels",
    caption: "See which orders came from your website or DrinksHarbour and prepare them for fulfilment.",
  },
  {
    name: "Invoicing", icon: ReceiptText, file: "invoice", path: "money/#module-invoice",
    alt: "Core invoicing screen showing amounts due and payment status",
    caption: "Create invoices from orders and check which customers have paid and who still owes you.",
  },
];

// Native radio buttons keep the tour operable with arrow keys, even before hydration.
export default function ProofScreens() {
  return (
    <section id="proof" className={styles.tour} aria-labelledby="proof-title">
      <header>
        <h2 id="proof-title">Inside Arcetrix Core</h2>
        <Link href="/core/">Explore all features <Arrow /></Link>
      </header>
      <fieldset className={styles.gallery}>
        <legend className="sr-only">Choose a Core screen</legend>
        {screens.map(({ name, icon: Icon, file, path, alt, caption }, i) => (
          <div key={file} className={styles.item}>
            <label>
              <input type="radio" name="core-screen" defaultChecked={!i} />
              <Icon size={20} strokeWidth={1.7} aria-hidden />
              {name}
            </label>
            <figure>
              <div className={styles.screen}>
                <div aria-hidden="true"><i /><i /><i /> Arcetrix Core / {name}</div>
                <Image src={`/core/screenshots/${file}.png`} alt={alt} width={1440} height={810} />
              </div>
              <figcaption>
                <p>{caption}</p>
                <Link href={`/core/features/${path}`}>Explore {name.toLowerCase()} <Arrow /></Link>
              </figcaption>
            </figure>
          </div>
        ))}
      </fieldset>
    </section>
  );
}
