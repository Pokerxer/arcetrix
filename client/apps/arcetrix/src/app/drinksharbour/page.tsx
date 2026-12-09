import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Arrow, SiteFooter, SiteHeader } from "@/components/site-chrome";
import styles from "@/components/landing/drinksharbour.module.css";
import { COMMISSION_MAX, COMMISSION_MIN, MARKETPLACE_COMMISSION } from "@/content/drinksharbour";

const marketplace = "https://www.drinksharbour.com";

export const metadata: Metadata = {
  title: "DrinksHarbour | Nigerian beverage marketplace by Arcetrix",
  description: "Shop drinks on DrinksHarbour or apply to sell on Arcetrix’s beverage marketplace. See how vendors use Arcetrix Core to manage their marketplace orders.",
  alternates: { canonical: "/drinksharbour/" },
};

type MarketplaceLink = {
  href: string;
  label: string;
  external: boolean;
};

type ShopperCard = {
  title: string;
  copy: string;
  link?: MarketplaceLink;
};

const shopperCards: ShopperCard[] = [
  {
    title: "Discover and order",
    copy: "Explore available products and check the listed options and price on the marketplace before placing an order.",
  },
  {
    title: "Get delivery details",
    copy: "Delivery options depend on your location and the order. Check the options shown by DrinksHarbour. DrinksHarbour requires customers buying alcohol to be 18 or older.",
  },
  {
    title: "Get order support",
    copy: "Use DrinksHarbour for questions about your marketplace order, payment or delivery.",
    link: { href: `${marketplace}/contact`, label: "Contact DrinksHarbour", external: true },
  },
];

const vendorSteps = [
  {
    title: "Maintain your range in Core",
    copy: "Record the products, sizes, pack prices and stock you manage at each fulfilment location.",
    result: "One accurate catalogue behind every channel you sell on.",
  },
  {
    title: "Publish an approved selection",
    copy: "Choose the range and prices to offer on DrinksHarbour, and set the locations that can fulfil marketplace orders.",
    result: "Only the selection you approve appears on the marketplace.",
  },
  {
    title: "Process orders in Core",
    copy: "See incoming marketplace orders, prepare stock and fulfil from a location that can serve the customer.",
    result: "Marketplace orders reach your team in the same place as your other sales.",
  },
  {
    title: "Keep shoppers informed",
    copy: "DrinksHarbour handles marketplace checkout, payments and customer support, including order updates.",
    result: "Your team stays focused on picking, packing and fulfilment.",
  },
] as const;

type FaqItem = {
  question: string;
  answer: string;
  link?: MarketplaceLink;
};

const faqItems: FaqItem[] = [
  {
    question: "Who handles my marketplace order?",
    answer: "DrinksHarbour runs marketplace checkout, coordinates orders and helps shoppers with questions. Beverage vendors prepare and fulfil the orders assigned to them.",
  },
  {
    question: "Can I sell different products on different channels?",
    answer: "Yes. Vendors can choose an approved selection, prices and fulfilment locations for DrinksHarbour while maintaining a different range on their own site or in store.",
  },
  {
    question: "How do vendors get paid?",
    answer: `You choose one of two arrangements. With commission, you set the shopper price and DrinksHarbour keeps ${COMMISSION_MIN}% to ${COMMISSION_MAX}% of each sale, depending on your Arcetrix Core plan. With markup on cost, you are paid your recorded cost plus a markup agreed with you, and DrinksHarbour adds its own margin to set the shopper price.`,
    link: { href: "#commission", label: "Compare the two options", external: false },
  },
  {
    question: "Where can I ask about my vendor application?",
    answer: "Use the Arcetrix contact page and choose DrinksHarbour so your enquiry can be routed to the right team.",
    link: { href: "/contact/?interest=drinksharbour", label: "Ask about selling", external: false },
  },
];

export default function DrinksHarbourPage() {
  return (
    <div className="shell" id="top">
      <SiteHeader />
      <main id="main">
        <div className="band">
          <section className={styles.hero} aria-labelledby="market-title">
            <div>
              <p className={styles.kicker}>Arcetrix’s beverage marketplace</p>
              <h1 id="market-title">DrinksHarbour</h1>
              <p className={styles.heroCopy}>Discover drinks from Nigerian beverage businesses. If you sell drinks, put an approved range in front of customers beyond your own shop.</p>
              <div className={styles.actions}>
                <a className="primary" href={`${marketplace}/shop`}>Shop drinks <Arrow diagonal /></a>
                <a className={styles.vendorAction} href="#sell"><span className={styles.vendorTag}>For vendors</span> Sell on DrinksHarbour <Arrow /></a>
              </div>
              <p className={styles.heroSupport}>
                Already ordered? <a href={`${marketplace}/contact`}>Get help with your order <Arrow diagonal /></a>
              </p>
            </div>
            <div className={styles.marketImage}>
              <Image src="/drinksharbour/marketplace-hero.webp" alt="A wine bottle and ribbon arranged as a gift" width={1320} height={880} sizes="(max-width: 780px) 90vw, 44vw" preload />
            </div>
          </section>
        </div>

        <section className={styles.audience} aria-labelledby="shopping-title">
          <header className={styles.audienceHead}>
            <h2 id="shopping-title">Buying through DrinksHarbour</h2>
            <div>
              <p className={styles.audienceLabel}>For shoppers</p>
              <p className={styles.audienceSummary}>Browse wines, spirits, beers, mixers and non-alcoholic drinks at{" "}
                <a className={styles.inlineLink} href={`${marketplace}/shop`}>drinksharbour.com</a>. Where a product offers multiple sizes or packs, select the one that suits you. DrinksHarbour handles checkout, payment and support.</p>
            </div>
          </header>
          <div className={styles.roles}>
            {shopperCards.map(({ title, copy, link }) => (
              <article key={title} className={styles.role}>
                <h3>{title}</h3>
                <p>{copy}</p>
                {link && <a className={styles.textLink} href={link.href}>{link.label} {link.external ? <Arrow diagonal /> : <Arrow />}</a>}
              </article>
            ))}
          </div>
        </section>

        <section id="sell" className={styles.vendor} aria-labelledby="vendor-title">
          <header className={styles.audienceHead}>
            <h2 id="vendor-title">Selling through the marketplace</h2>
            <div>
              <p className={styles.audienceLabel}>For vendors</p>
              <p className={styles.audienceSummary}>You manage your range and orders in Arcetrix Core. Shoppers browse, pay and get updates under the DrinksHarbour brand.</p>
              <div className={styles.split}>
                <div><h3>You manage in Arcetrix Core</h3><p>Catalogue, approved selection, prices, stock and fulfilment.</p></div>
                <div><h3>DrinksHarbour handles</h3><p>The storefront, checkout, payments and shopper support.</p></div>
              </div>
            </div>
          </header>
          <ol className={styles.timeline}>
            {vendorSteps.map(({ title, copy, result }) => (
              <li key={title} className={styles.step}>
                <div>
                  <h3>{title}</h3>
                  <p>{copy}</p>
                  <p className={styles.stepResult}>→ {result}</p>
                </div>
              </li>
            ))}
          </ol>
          <div id="commission" className={styles.terms}>
            <div className={styles.termsIntro}>
              <h3 id="terms-title">Choose how you’re paid</h3>
              <p>Every vendor picks one of two arrangements: commission on your price, or markup on your cost. Tell us which suits your business when you apply.</p>
            </div>
            <div className={styles.termsOptions}>
              <article className={styles.termsOption} aria-labelledby="terms-commission">
                <p className={styles.termsLabel}>Option 1</p>
                <h4 id="terms-commission">Commission</h4>
                <p>You set the price shoppers pay. DrinksHarbour keeps a commission on each sale and pays you the rest. The rate depends on your Arcetrix Core plan.</p>
                <table className={styles.commissionTable} aria-labelledby="terms-commission">
                  <thead><tr><th scope="col">Core plan</th><th scope="col">Commission per sale</th></tr></thead>
                  <tbody>
                    {MARKETPLACE_COMMISSION.map(({ plans, ratePercent }) => (
                      <tr key={plans}><th scope="row">{plans}</th><td>{ratePercent}%</td></tr>
                    ))}
                  </tbody>
                </table>
              </article>
              <article className={styles.termsOption} aria-labelledby="terms-markup">
                <p className={styles.termsLabel}>Option 2</p>
                <h4 id="terms-markup">Markup on cost</h4>
                <p>You record what each product costs you. For every sale you are paid that cost plus a markup we agree with you. DrinksHarbour adds its own margin on top to set the shopper price.</p>
                <ul className={styles.termsPoints}>
                  <li>Your payout per item is fixed by your cost and your agreed markup.</li>
                  <li>The markup percentage is agreed with each vendor.</li>
                </ul>
                <Link className={styles.textLink} href="/contact/?interest=drinksharbour">Ask about markup terms <Arrow /></Link>
              </article>
            </div>
          </div>
          <div className={styles.actions}>
            <a className="primary" href={`${marketplace}/vendors/register/apply`}>Apply to sell <Arrow diagonal /></a>
            <Link className={styles.textLink} href="/core/">Explore Arcetrix Core <Arrow /></Link>
          </div>
        </section>

        <section className={styles.faqSection} aria-labelledby="market-faq">
          <div className={styles.faqLayout}>
            <h2 id="market-faq">Common questions</h2>
            <div className={styles.faq}>
              {faqItems.map(({ question, answer, link }) => (
                <details key={question}>
                  <summary className={styles.faqSummary}>{question}</summary>
                  <p>{answer}</p>
                  {link && <Link className={styles.textLink} href={link.href}>{link.label} <Arrow /></Link>}
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
