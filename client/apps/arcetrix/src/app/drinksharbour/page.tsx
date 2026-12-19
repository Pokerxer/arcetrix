import { Showcase } from "@/components/showcase/Showcase";
import { marketplaceViews } from "@/components/showcase/views";
import hero from "@/components/showcase/product-hero.module.css";
import type { Metadata } from "next";
import { PackageSearch, Truck, MessagesSquare, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Arrow, SiteFooter, SiteHeader } from "@/components/site-chrome";
import styles from "@/components/landing/drinksharbour.module.css";
import { COMMISSION_MAX, COMMISSION_MIN, MARKETPLACE_COMMISSION } from "@/content/drinksharbour";
import { faqJsonLd, jsonLdHtml, pageMetadata } from "@/lib/seo";

const marketplace = "https://www.drinksharbour.com";

export const metadata: Metadata = pageMetadata({
  title: "DrinksHarbour | Beverage marketplace · Nigeria",
  description: "Shop drinks in Nigeria on DrinksHarbour, or apply to sell on Arcetrix’s beverage marketplace. See how vendors manage marketplace orders in Arcetrix Core.",
  path: "/drinksharbour/",
});

type MarketplaceLink = {
  href: string;
  label: string;
  external: boolean;
};

type ShopperCard = {
  icon: LucideIcon;
  title: string;
  copy: string;
  link?: MarketplaceLink;
};

const shopperCards: ShopperCard[] = [
  {
    icon: PackageSearch,
    title: "Discover and order",
    copy: "Choose a drink, compare bottle and pack prices, then add your selection to the basket.",
  },
  {
    icon: Truck,
    title: "Get delivery details",
    copy: "Check delivery options for your address at checkout. You must be 18 or older to buy alcohol on DrinksHarbour.",
  },
  {
    icon: MessagesSquare,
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
    question: "Is DrinksHarbour available outside Nigeria?",
    answer: "Not today. DrinksHarbour operates in Nigeria. Businesses in other countries can still run their shops and stock on Arcetrix Core and sell through their own website.",
    link: { href: "/core/", label: "Explore Arcetrix Core", external: false },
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
      {/* FAQPage restates the visible "Common questions" list below. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd(faqItems)) }} />
      <SiteHeader />
      <main id="main">
        <div className="band">
          <section className={`${hero.layout} ${styles.marketHero}`} aria-labelledby="market-title">
            <div>
              <p className={styles.kicker}>Beverage marketplace · Nigeria</p>
              <h1 id="market-title">DrinksHarbour <span>One harbour, endless possibilities.</span></h1>
              <p>Shop drinks from businesses across Nigeria. If you sell drinks, list your range and manage orders in Arcetrix Core.</p>
              <div className={hero.actions}>
                <a className="primary" href={`${marketplace}/shop`}>Shop drinks <Arrow diagonal /></a>
                <a className={styles.vendorAction} href="#sell">Sell on DrinksHarbour <Arrow /></a>
              </div>
              <p className={styles.heroSupport}>
                Already ordered? <a href={`${marketplace}/contact`}>Get help with your order <Arrow diagonal /></a>
              </p>
            </div>
            <Showcase name="drinksharbour" legend="Explore the marketplace" views={marketplaceViews} />
          </section>
        </div>

        <section id="shopping" className={styles.audience} aria-labelledby="shopping-title">
          <header className={styles.audienceHead}>
            <div>
              <h2 id="shopping-title">Ordering drinks online</h2>
              <div className={styles.marketImage}>
                <Image src="/drinksharbour/marketplace-hero.webp" alt="A wine bottle and ribbon arranged as a gift" width={1320} height={880} sizes="(max-width: 780px) 90vw, 44vw" />
              </div>
            </div>
            <div>
              <p className={styles.audienceLabel}>For shoppers</p>
              <p className={styles.audienceSummary}>Shoppers in Nigeria can browse wines, spirits, beers, mixers and non-alcoholic drinks at{" "}
                <a className={styles.inlineLink} href={`${marketplace}/shop`}>drinksharbour.com</a>. Where a product offers multiple sizes or packs, select the one that suits you. DrinksHarbour handles checkout, payment and support.</p>
              <div className={styles.roles}>
                {shopperCards.map(({ title, copy, link, icon: Icon }) => (
                  <article key={title} className={styles.role}>
                    <Icon size={24} aria-hidden />
                    <h3>{title}</h3>
                    <p>{copy}</p>
                    {link && <a className={styles.textLink} href={link.href}>{link.label} {link.external ? <Arrow diagonal /> : <Arrow />}</a>}
                  </article>
                ))}
              </div>
            </div>
          </header>
        </section>

        <section id="sell" className={styles.vendor} aria-labelledby="vendor-title">
          <header className={styles.audienceHead}>
            <h2 id="vendor-title">Sell on DrinksHarbour</h2>
            <div>
              <p className={styles.audienceLabel}>For vendors</p>
              <p className={styles.audienceSummary}>Choose the products and sizes you want to list. Your staff prepare orders in Arcetrix Core while shoppers get updates from DrinksHarbour.</p>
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
