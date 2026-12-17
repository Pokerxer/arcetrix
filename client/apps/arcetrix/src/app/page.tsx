import type { Metadata } from "next";
import Link from "next/link";
import { Armchair, Boxes, Globe2, ShoppingBag, Store, Warehouse, Wine } from "lucide-react";
import HeroArt from "@/components/HeroArt";
import { Arrow, CONTACT_EMAIL, SiteFooter, SiteHeader, WHATSAPP_DISPLAY, whatsapp } from "@/components/site-chrome";
import ContactDialog from "@/components/core/ContactDialog";
import ModuleGrid from "@/components/landing/ModuleGrid";
import ProofScreens from "@/components/landing/ProofScreens";
import styles from "@/components/landing/landing.module.css";
import home from "@/components/landing/home.module.css";
import { BUSINESS_SOLUTIONS } from "@/content/business-solutions";
import { CORE_FROM_PRICE, CORE_PLANS, CORE_TRIAL_DAYS } from "@/content/core";
import { getFx } from "@/lib/fx";
import { price, type Fx } from "@/lib/price";
import { OFFERINGS } from "@/content/offerings";
import { getSiteUrl } from "@/lib/site";

// Lead-generation copy (tasks/homepage-leads.md): Core leads, websites and DrinksHarbour
// follow as add-ons. Every claim restates src/content/*.ts — no figures, testimonials or
// promises that the content files don't already publish.

// Prices display in US dollars at the current rate (src/lib/price.ts); billing stays in naira.
const fromPrice = (fx: Fx | null) => price(CORE_FROM_PRICE, fx);

export async function generateMetadata(): Promise<Metadata> {
  const from = fromPrice(await getFx());
  const description = `Arcetrix Core runs POS, inventory, invoicing, accounting and staff for retailers, wholesalers and showrooms in Nigeria. Plans from ${from}/month; ${CORE_TRIAL_DAYS}-day trial for eligible new workspaces.`;
  const ogDescription = `Sell at the counter, track stock across shops and warehouses, invoice customers and keep the books in one workspace. Plans from ${from} a month.`;
  return {
  title: { absolute: "POS, Inventory & Business Software in Nigeria | Arcetrix" },
  description,
  alternates: { canonical: "/" },
  // Page-level openGraph replaces the layout's object, so type/siteName/images are repeated.
  openGraph: {
    type: "website", siteName: "Arcetrix", url: "/", locale: "en_NG",
    title: "Arcetrix Core: POS, inventory and accounting software for Nigerian businesses",
    description: ogDescription,
    images: [{ url: "/core/screenshots/pos.png", width: 1440, height: 810, alt: "Arcetrix Core point-of-sale dashboard with sample data" }],
  },
  };
}

const WHATSAPP_HELLO = "Hello Arcetrix, I would like to discuss Arcetrix Core.";

// Pain → the Core module that answers it. Each fix restates a module description in core.ts.
const pains = [
  ["Stock never matches the count.", "Inventory keeps quantities for every shop and warehouse, with each movement recorded."],
  ["The till doesn’t balance at closing.", "Cashier sessions reconcile cash, card, bank transfer and mobile payments."],
  ["Online sold what the shop already sold.", "Website and DrinksHarbour orders draw on the same stock as the counter."],
  ["I can’t see every branch at once.", "Roles control what each person sees, and each till belongs to its shop."],
  ["I don’t know who still owes me.", "Invoices show what has been paid and what is still due."],
  ["Everything gets typed twice for the accountant.", "Sales, purchases and POS takings post to the ledger as they happen."],
] as const;

// "Before you book" — each answer restates CORE_FAQS / CORE_PLAN_INCLUDES.
const objections = (from: string) => [
  ["What does it cost?", `Plans start at ${from} a month at today’s exchange rate, charged in naira. A billing manager prepays for 1, 3, 6 or 12 months.`],
  ["Can I try it first?", `Eligible new workspaces get a ${CORE_TRIAL_DAYS}-day trial with up to 50 products, one staff user, one shop and two POS registers.`],
  ["Is it hard to set up?", "No technical skills needed. Core runs online, so there is nothing to install, and Arcetrix helps you choose a plan and set up your workspace."],
  ["Does it work on my phone?", "Yes. Core works on phone, tablet and desktop. The POS is designed for tablets and touchscreen counters."],
  ["Is it only for drinks businesses?", "No. Core works for retailers, wholesalers, showrooms and any business that manages products or takes orders."],
  ["What happens to my data?", "Your data is yours. We can export your products, customers and order history in standard formats."],
] as const;

const offerings = [
  { id: "core", icon: Boxes, category: "Business software", label: "See what Core does" },
  { id: "drinksharbour", icon: ShoppingBag, category: "Beverage marketplace", label: "Sell on DrinksHarbour" },
  { id: "websites", icon: Globe2, category: "Website design & management", label: "Get a website" },
] as const;

const channelExample = [
  ["At the counter", "Staff sell in the shop and record stock movements at that location."],
  ["On the retailer’s site", "Direct customers shop under the retailer’s brand. Orders come back to Core."],
  ["On DrinksHarbour", "Marketplace shoppers order an approved selection and receive updates from DrinksHarbour."],
] as const;

const solutionIcons = { retail: Store, wholesale: Warehouse, showrooms: Armchair, beverage: Wine } as const;

// Structured data from the same constants as the page (no ratings, no ₦0 trial offer).
function jsonLd() {
  const site = getSiteUrl().origin;
  const priced = CORE_PLANS.filter((p): p is typeof p & { priceMonthly: number } => p.priceMonthly !== null);
  const org = `${site}/#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization", "@id": org, name: "Arcetrix", url: `${site}/`, logo: `${site}/icon.svg`, email: CONTACT_EMAIL,
        contactPoint: [{ "@type": "ContactPoint", contactType: "sales", email: CONTACT_EMAIL, telephone: WHATSAPP_DISPLAY.replace(/\s/g, ""), areaServed: "NG", availableLanguage: "en" }],
        brand: [{ "@type": "Brand", name: "Arcetrix Core" }, { "@type": "Brand", name: "DrinksHarbour" }],
      },
      { "@type": "WebSite", "@id": `${site}/#website`, url: `${site}/`, name: "Arcetrix", publisher: { "@id": org }, inLanguage: "en-NG" },
      {
        "@type": "SoftwareApplication", "@id": `${site}/core/#software`, name: "Arcetrix Core", url: `${site}/core/`,
        applicationCategory: "BusinessApplication", applicationSubCategory: "Point of sale, inventory and accounting software",
        operatingSystem: "Web browser", publisher: { "@id": org }, screenshot: `${site}/core/screenshots/pos.png`,
        description: "Business management software for point of sale, inventory, warehouses, purchasing, invoicing, accounting and staff.",
        featureList: ["Point of sale", "Inventory management", "Warehouses and stock transfers", "Purchasing", "Invoicing and payments", "Accounting and tax", "Financial reports", "Staff, attendance and appraisals"],
        offers: {
          "@type": "AggregateOffer", priceCurrency: "NGN", url: `${site}/pricing/#core`, offerCount: priced.length,
          lowPrice: Math.min(...priced.map((p) => p.priceMonthly)), highPrice: Math.max(...priced.map((p) => p.priceMonthly)),
          offers: priced.map((p) => ({
            "@type": "Offer", name: p.name, price: p.priceMonthly, priceCurrency: "NGN",
            priceSpecification: { "@type": "UnitPriceSpecification", price: p.priceMonthly, priceCurrency: "NGN", billingDuration: "P1M", unitText: "month" },
          })),
        },
      },
    ],
  };
}

export default async function Home() {
  const from = fromPrice(await getFx());
  return (
    <div className="shell" id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()).replace(/</g, "\\u003c") }} />
      <SiteHeader />
      <main id="main">
        <div className="band">
          <section className={styles.homeHero} aria-labelledby="home-title">
            <div>
              <p className={styles.kicker}>Arcetrix Core · Business software</p>
              <h1 id="home-title">Know your stock, sales and cash. <span className={home.marker}>In every shop.</span></h1>
              <p>Arcetrix Core is POS, inventory and accounting software for retailers, wholesalers and showrooms in Nigeria. Sell at the counter, track stock at every location, send invoices and keep your books in one workspace your staff can use.</p>
              <div className={styles.actions}>
                <a className="primary" href="/contact/?interest=core" data-contact="demo" data-source="home-hero">Book a Core demo <Arrow /></a>
                <a className="simple" href={whatsapp(WHATSAPP_HELLO)} target="_blank" rel="noreferrer">Chat on WhatsApp <Arrow diagonal /></a>
              </div>
              <p className={home.heroNote}>Plans from <strong>{from}/month</strong> at today’s rate, charged in naira · {CORE_TRIAL_DAYS}-day trial for eligible new workspaces · <Link href="/pricing/#core">See Core plans and prices</Link></p>
            </div>
            <HeroArt />
          </section>
        </div>

        <section id="problems" className={styles.section} aria-labelledby="problems-title">
          <div className={styles.sectionHeading}>
            <h2 id="problems-title">Sound familiar?</h2>
            <p>The day-to-day problems Arcetrix Core is built to fix, from a single shop to several outlets and a warehouse.</p>
          </div>
          <dl className={home.painGrid}>
            {pains.map(([pain, fix]) => (
              <div key={pain}>
                <dt>“{pain}”</dt>
                <dd>{fix}</dd>
              </div>
            ))}
          </dl>
          <p className={home.moduleMore}>
            <a className={styles.textLink} href="/contact/?interest=core" data-contact="demo" data-source="home-problems">Show me how this works for my business <Arrow /></a>
          </p>
        </section>

        <ModuleGrid />

        <ProofScreens />

        <section id="how-it-works" className={styles.example} aria-labelledby="example-title">
          <div className={styles.sectionHeading}>
            <h2 id="example-title">Shop, website and marketplace orders in one queue</h2>
            <p>Say you run two shops and a warehouse. You set products, prices and stock once in Core, then choose what each channel sells and which location fulfils it.</p>
          </div>
          <div className={home.flowDiagram}>
            <ul className={home.flowChannels}>
              {channelExample.map(([channel, copy]) => (
                <li key={channel}>
                  <h3>{channel}</h3>
                  <p>{copy}</p>
                </li>
              ))}
            </ul>
            <div className={home.flowJoin} aria-hidden="true"><span>↓</span><span>↓</span><span>↓</span></div>
            <div className={home.flowCore}>
              <p className={styles.kicker}>Arcetrix Core</p>
              <h3>One order queue behind every channel</h3>
              <p>Orders arrive in Core with their source recorded. Staff fulfil them from the shop or warehouse that can serve the order, and availability updates follow the rules for each connected channel.</p>
            </div>
          </div>
        </section>

        <section id="solutions" className={styles.section} aria-labelledby="home-solutions">
          <div className={styles.sectionHeading}>
            <h2 id="home-solutions">Built for retailers, wholesalers and showrooms</h2>
            <p>Retail counters, trade orders, showroom visits or drinks. Pick the workflow closest to yours.</p>
          </div>
          <ul className={home.solutionGrid}>
            {BUSINESS_SOLUTIONS.map(({ id, name, outcome }) => {
              const Icon = solutionIcons[id];
              return (
                <li key={id}>
                  <Link className={home.solutionCard} href={`/solutions/#${id}`}>
                    <span className={home.solutionIcon}><Icon aria-hidden="true" size={21} strokeWidth={1.6} /></span>
                    <span className={home.solutionCopy}><strong>{name}</strong><small>{outcome}</small></span>
                    <Arrow />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className={home.moduleMore}>
            <span>Not sure which fits? Tell us what you sell and how many locations you run.</span>
            <a className={styles.textLink} href={whatsapp(WHATSAPP_HELLO)} target="_blank" rel="noreferrer">Chat on WhatsApp <Arrow diagonal /></a>
          </p>
        </section>

        <section id="offerings" className={styles.section} aria-labelledby="offerings-title">
          <div className={styles.sectionHeading}>
            <h2 id="offerings-title">Add a website or a marketplace when you’re ready</h2>
            <p>Core runs the business. Add a managed website under your own brand, or sell to drinks shoppers on DrinksHarbour.</p>
          </div>
          <div className={home.offerGrid}>
            {offerings.map(({ id, icon: Icon, category, label }) => {
              const offering = OFFERINGS[id];
              return (
                <article key={id} className={home.offerCard} data-offering={id}>
                  <Icon aria-hidden="true" size={26} strokeWidth={1.5} />
                  <p className={styles.kicker}>{category}</p>
                  <h3>{offering.name}</h3>
                  <p className={home.offerSummary}>{offering.summary}</p>
                  <ul>{offering.highlights.map((highlight) => <li key={highlight}>{highlight}</li>)}</ul>
                  <Link className={`${styles.textLink} ${home.cardAction}`} href={`/${id}/`}>{label} <Arrow /></Link>
                </article>
              );
            })}
          </div>
        </section>

        <section id="before-you-book" className={styles.section} aria-labelledby="faq-title">
          <div className={styles.sectionHeading}>
            <h2 id="faq-title">Before you book</h2>
            <p>Straight answers to what owners ask first. More on the <Link href="/core/#questions">Core page</Link> and <Link href="/pricing/#core">pricing</Link>.</p>
          </div>
          <dl className={home.painGrid}>
            {objections(from).map(([question, answer]) => (
              <div key={question}>
                <dt>{question}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="contact" className={styles.closing} aria-labelledby="home-contact">
          <div>
            <h2 id="home-contact">See Core with your own products and locations</h2>
            <p>Tell us what you sell, where you sell it and which tasks you want to bring into Core. We’ll help you choose a plan and set up your workspace.</p>
          </div>
          <div className={styles.actions}>
            <a className="primary" href="/contact/?interest=core" data-contact="demo" data-source="home-closing">Book a Core demo <Arrow /></a>
            <a className="simple" href={whatsapp(WHATSAPP_HELLO)} target="_blank" rel="noreferrer">Chat on WhatsApp <Arrow diagonal /></a>
            <Link className={styles.textLink} href="/pricing/#core">View pricing <Arrow /></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
      <ContactDialog />
    </div>
  );
}
