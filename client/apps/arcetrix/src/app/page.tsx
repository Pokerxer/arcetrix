import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { Armchair, MessageCircle, Store, Warehouse, Wine } from "lucide-react";
import HeroArt from "@/components/HeroArt";
import { Arrow, SiteFooter, SiteHeader, whatsapp } from "@/components/site-chrome";
import ContactDialog from "@/components/core/ContactDialog";
import ModuleGrid from "@/components/landing/ModuleGrid";
import ProofScreens from "@/components/landing/ProofScreens";
import styles from "@/components/landing/landing.module.css";
import home from "@/components/landing/home.module.css";
import { BUSINESS_SOLUTIONS } from "@/content/business-solutions";
import { RegionPrice } from "@/components/region/RegionPrice";
import { formatNaira } from "@/content/website-pricing";
import { CORE_FROM_PRICE, CORE_TRIAL_DAYS } from "@/content/core";
import { CORE_FROM_PRICE_USD, formatUsdList } from "@/content/international-pricing";
import { OFFERINGS } from "@/content/offerings";
import { coreSoftwareJsonLd, faqJsonLd, jsonLdHtml, pageMetadata } from "@/lib/seo";

// Lead-generation copy (tasks/homepage-leads.md): Core leads, websites and DrinksHarbour
// follow as add-ons. Every claim restates src/content/*.ts — no figures, testimonials or
// promises that the content files don't already publish.
// Global positioning (tasks/global-positioning-and-pricing.md): lead with outcomes, not
// geography; the price anchor is the international USD list price.
const FROM = formatUsdList(CORE_FROM_PRICE_USD);

export async function generateMetadata(): Promise<Metadata> {
  // Global metadata (agency-seo): no OG locale or Nigeria-only areaServed; USD anchor.
  return pageMetadata({
    title: "POS, Inventory & Business Management Software | Arcetrix",
    description: `POS, inventory, invoicing and accounting software for retailers, wholesalers, showrooms, bars and restaurants. Every shop in one workspace, from ${FROM}/month.`,
    path: "/",
    socialTitle: "Arcetrix Core: POS, inventory and accounting software for growing businesses",
    socialDescription: `Sell at the counter, track stock across shops and warehouses, invoice customers and keep the books in one workspace. Plans from ${FROM} a month; ${CORE_TRIAL_DAYS}-day trial for eligible new workspaces.`,
  });
}

const WHATSAPP_HELLO = "Hello Arcetrix, I would like to discuss Arcetrix Core.";

// Pain → the Core module that answers it. Each fix restates a module description in core.ts.
const pains = [
  ["Stock never matches the count.", "Inventory keeps quantities for every shop and warehouse, with each movement recorded."],
  ["The till doesn’t balance at closing.", "Cashier sessions reconcile cash, card, bank transfer and mobile payments."],
  ["Online sold what the shop already sold.", "Website and marketplace orders draw on the same stock as the counter."],
  ["I can’t see every branch at once.", "Owners see every shop and warehouse on one screen. Each till and cashier stays with its own shop."],
  ["I don’t know who still owes me.", "Invoices show what has been paid and what is still due."],
  ["Everything gets typed twice for the accountant.", "Sales, purchases and POS takings post to the ledger as they happen."],
] as const;

// "Before you book" — each answer restates CORE_FAQS / CORE_PLAN_INCLUDES.
const objections = [
  ["What does it cost?", `International plans start at ${FROM} per month. In Nigeria, plans start at ${formatNaira(CORE_FROM_PRICE)} per month. You can prepay for 1, 3, 6 or 12 months.`],
  ["Can I try it first?", `Eligible new workspaces in any country get a ${CORE_TRIAL_DAYS}-day trial with up to 50 products, one staff user, one shop and two POS registers.`],
  ["Is it hard to set up?", "No technical skills needed. Arcetrix helps you choose a plan and set up your workspace."],
  ["Does it work in my country, on my devices?", "Yes. Core runs online in a web browser, so there is nothing to install wherever your business is. It works on phone, tablet and desktop. The POS is designed for tablets and touchscreen counters."],
  ["Is it only for one kind of business?", "No. Core works for retailers, wholesalers, showrooms, bars, restaurants and any business that manages products or takes orders."],
  ["What happens to my data?", "Your data is yours. We can export your products, customers and order history in standard formats."],
] as const;

const offerings = [
  { id: "core", art: "core", category: "Business software", label: "See what Core does" },
  { id: "drinksharbour", art: "marketplace", category: "Beverage marketplace · Nigeria", label: "Sell on DrinksHarbour" },
  { id: "websites", art: "website", category: "Website design & management", label: "Get a website" },
] as const;

const channelExample = [
  ["pos", "At the counter", "Staff sell in the shop and record stock movements at that location."],
  ["website", "On the retailer’s site", "Direct customers shop under the retailer’s brand. Orders come back to Core."],
  ["marketplace", "On a marketplace", "Drinks sellers in Nigeria can list an approved selection on DrinksHarbour. Shoppers get updates from DrinksHarbour."],
] as const;

const solutionIcons = { retail: Store, wholesale: Warehouse, showrooms: Armchair, beverage: Wine } as const;

// Structured data from the same constants as the page (no ratings, no trial offer).
// Organization/WebSite come from the root layout; FAQPage restates the visible "Before you book" list.
function jsonLd() {
  return [coreSoftwareJsonLd(), faqJsonLd(objections.map(([question, answer]) => ({ question, answer })))];
}

export default function Home() {
  return (
    <div className="shell" id="top">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd()) }} />
      <SiteHeader />
      <main id="main">
        <div className="band">
          <section className={styles.homeHero} aria-labelledby="home-title">
            <div>
              <p className={styles.kicker}>Arcetrix Core</p>
              <h1 id="home-title">Know your stock, sales and cash. <span className={home.marker}>In every shop.</span></h1>
              <p>Run your point of sale, track inventory across shops and warehouses, and send invoices from one workspace.</p>
              <div className={styles.actions}>
                <a className="primary" href="/contact/?interest=core" data-contact="demo" data-source="home-hero">Book a Core demo <Arrow /></a>
                <a className="simple" href={whatsapp(WHATSAPP_HELLO)} target="_blank" rel="noreferrer"><MessageCircle size={19} aria-hidden /> <span><span className={home.chatPrefix}>Chat on </span>WhatsApp</span></a>
              </div>
              <p className={home.heroNote}>
                <Link href="/pricing/#core">From <strong><RegionPrice intl={FROM} ng={formatNaira(CORE_FROM_PRICE)} />/month</strong></Link>
                {" · "}{CORE_TRIAL_DAYS}-day trial for eligible new workspaces<br />
                <a className="region-intl" href="/pricing/?region=ng#core">See Nigerian pricing</a>
                <a className="region-ng" href="/pricing/?region=international#core">See international pricing</a>
              </p>
            </div>
            <HeroArt />
          </section>
        </div>

        <ProofScreens />

        <section id="problems" className={styles.section} aria-labelledby="problems-title">
          <div className={styles.sectionHeading}>
            <h2 id="problems-title">Everyday problems Core can solve</h2>
            <p>Trace a stock discrepancy, a short till or a missing payment back to the transaction that needs attention.</p>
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

        <section id="how-it-works" className={styles.example} aria-labelledby="example-title">
          <div className={styles.sectionHeading}>
            <h2 id="example-title">One order queue for every location</h2>
            <p>Say you run two shops and a warehouse. You set products, prices and stock once in Core, then choose what each channel sells and which location fulfils it.</p>
          </div>
          <div className={home.flowDiagram}>
            <ul className={home.flowChannels}>
              {channelExample.map(([art, channel, copy]) => (
                <li key={channel}>
                  <Image src={`/art/${art}.webp`} width={100} height={100} alt="" />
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
            <h2 id="home-solutions">How does your business sell?</h2>
            <p>Retail counters, trade orders, showroom visits or a drinks range. Pick the workflow closest to yours.</p>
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
            <p>Core runs the business. Add a website under your own brand, designed and managed by Arcetrix for businesses in any country. Drinks sellers in Nigeria can also list on DrinksHarbour, our marketplace.</p>
          </div>
          <div className={home.offerGrid}>
            {offerings.map(({ id, art, category, label }) => {
              const offering = OFFERINGS[id];
              return (
                <article key={id} className={home.offerCard} data-offering={id}>
                  <Image src={`/art/${art}.webp`} width={144} height={144} alt="" />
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
          <div className={home.questions}>
            {objections.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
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
