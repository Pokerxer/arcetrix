import { Showcase } from "@/components/showcase/Showcase";
import { websiteViews } from "@/components/showcase/views";
import hero from "@/components/showcase/product-hero.module.css";
import type { Metadata } from "next";
import { RegionSwitch } from "@/components/region/RegionSwitch";
import { PriceRange } from "@/components/pricing/Prices";
import { RegionPrice } from "@/components/region/RegionPrice";
import { WEBSITE_PRICES_USD, formatUsdList } from "@/content/international-pricing";
import Link from "next/link";
import { CompanyPage } from "@/components/company/CompanyPage";
import { Building2, GalleryHorizontal, ShoppingBag, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Arrow } from "@/components/site-chrome";
import { WEBSITE_PLANS, formatNaira } from "@/content/website-pricing";
import styles from "@/components/company/company.module.css";
import web from "./websites.module.css";
import { faqJsonLd, jsonLdHtml, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Website Design & Management for Small Business | Arcetrix",
  description: "Arcetrix designs, builds and manages branded websites for businesses in any country, delivered remotely. Catalogue, prices and stock flow from Arcetrix Core.",
  path: "/websites/",
});

/** The Core connection, from published service facts — this is the spine of the page. */
const formatIcons = {
  "brand-site": Building2,
  showroom: GalleryHorizontal,
  "online-store": ShoppingBag,
};
const coreFlow = [
  {
    icon: ArrowUpRight,
    label: "From Core to your website",
    text: "Update products, prices and availability in your Core workspace. The site displays what you approve for this channel.",
  },
  {
    icon: ArrowDownLeft,
    label: "From your website to Core",
    text: "Orders and quote requests from the site flow into Core for your staff to handle.",
  },
] as const;

/** What each standard package sends into Core — grounded in the published package features. */
const intoCore: Record<string, string> = {
  "brand-site": "Customer enquiries",
  showroom: "Quote requests",
  "online-store": "Orders",
};

const delivery = [
  ["Scope the project", "We agree on your customer journey, pages, catalogue needs and integrations. You receive a written scope and payment schedule before work starts."],
  ["Review the design", "We turn your brand, content and products into a responsive design. You review the main customer journeys before we build the complete site."],
  ["Build and launch", "We test the agreed pages and workflows, prepare domain and hosting settings, then review the site with you before launch."],
  ["Keep it current", "Monthly care begins at launch and covers hosting, maintenance and agreed content updates within the package’s included time."],
] as const;

/** Review checkpoints restated from each delivery step — steps 1–3 are approvals by the client. */
const checkpoints = ["You approve the scope", "You review the design", "You approve the working site"] as const;

const faq = [
  ["Does my website need Arcetrix Core?", "Yes. Every Arcetrix website runs on a Core subscription. Your site displays the products, prices and availability you approve in your workspace, and orders or enquiries flow back to your staff. Custom projects also run on Core; their other terms are set in your proposal."],
  ["Can I use my existing domain?", "Yes. We can plan the launch around your existing domain or help you set up a new one under your business name."],
  ["What if I need more pages or products?", "We can scope a custom project for a larger catalogue, advanced integrations or customer journeys beyond the standard packages."],
  ["Who handles my online orders?", "Your business manages its customer relationships and fulfilment. Orders and quote requests from the site flow into Core for your staff to handle."],
  ["Do you work with businesses outside Nigeria?", "Yes. We design, build and manage websites for businesses in any country, and work with you remotely from scope to launch."],
  ["When do I pay?", "After you approve the scope for a standard package, you pay a 50% build deposit. Outside Nigeria, Arcetrix invoices it in US dollars; in Nigeria you can pay in naira through Arcetrix checkout. The balance is due after you approve the site and before launch. Monthly care starts at launch. Custom project terms are set in your proposal."],
] as const;

export default function WebsitesPage() {
  return (
    <CompanyPage>
      {/* FAQPage restates the visible "Website FAQs" list below. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(faqJsonLd(faq.map(([question, answer]) => ({ question, answer })))) }} />
      <section className={`band ${hero.layout}`} aria-labelledby="websites-heading">
        <div>
          <p className={styles.kicker}>Website design & management</p>
          <h1 id="websites-heading">Your website. Your brand. <span>Built on Core.</span></h1>
          <p className={styles.lede}>We design and manage your website on your own domain. Choose what to publish from Arcetrix Core and receive orders or quote requests in the same workspace.</p>
          <div className={hero.actions}>
            <Link className="primary" href="/contact/?interest=websites">Discuss your website <Arrow /></Link>
            <Link className="simple" href="#packages">View packages <Arrow /></Link>
          </div>
        </div>
        <Showcase name="websites" legend="Preview a sample furniture website" views={websiteViews} />
      </section>

      <section className={web.spineSection} aria-labelledby="integration-heading">
        <div>
          <h2 id="integration-heading">Update your catalogue once.</h2>
          <Link className={`${styles.inlineLink} ${web.bandLink}`} href="/core/">Explore Arcetrix Core <Arrow /></Link>
        </div>
        <div className={web.spinePoints}>
          {coreFlow.map(({ label, text, icon: Icon }) => (
            <div key={label} className={web.point}>
              <Icon size={22} aria-hidden /><h3>{label}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="packages" className={`${styles.section} ${web.packages}`} aria-labelledby="formats-heading">
        <div className={styles.sectionHeading}>
          <h2 id="formats-heading">Which website fits your business?</h2>
          <p>Builds cost <PriceRange item="build" />. Each package requires a separate Core subscription. You pay half of the build at kickoff and the balance before launch.</p>
        </div>
        <RegionSwitch />
        <div className={web.formatGrid}>
          {WEBSITE_PLANS.map(({ id, name, summary, pages, catalogueEntries, careHours, buildPriceNgn, monthlyNgn, depositNgn }) => {
            const usd = WEBSITE_PRICES_USD[id];
            const Icon = formatIcons[id];
            return (
              <article key={id} className={web.formatCard}>
                <Icon className={web.formatIndex} size={46} aria-hidden />
                <h3>{name}</h3>
                <p>{summary}</p>
                <dl className={web.formatFacts}>
                  <div><dt>Build</dt><dd><RegionPrice intl={formatUsdList(usd.build)} ng={formatNaira(buildPriceNgn)} /></dd></div>
                  <div><dt>50% deposit</dt><dd><RegionPrice intl={formatUsdList(usd.deposit)} ng={formatNaira(depositNgn)} /></dd></div>
                  <div><dt>Monthly care</dt><dd><RegionPrice intl={formatUsdList(usd.monthly)} ng={formatNaira(monthlyNgn)} /></dd></div>
                  <div><dt>Pages</dt><dd>Up to {pages}</dd></div>
                  {catalogueEntries > 0 ? <div><dt>Catalogue</dt><dd>{catalogueEntries} entries</dd></div> : null}
                  <div><dt>Updates</dt><dd>{careHours} {careHours === 1 ? "hour" : "hours"} / month</dd></div>
                  <div><dt>Into Core</dt><dd>{intoCore[id]}</dd></div>
                </dl>
                {/* Online deposits are naira-only (Kora); international buyers request a USD quote. */}
                <Link className={`region-ng ${styles.inlineLink} ${web.cardLink}`} href={`/checkout/?plan=${id}`}>Review {name} deposit <Arrow /></Link>
                <Link className={`region-intl ${styles.inlineLink} ${web.cardLink}`} href={`/contact/?interest=websites&plan=${id}&region=international`}>Request a quote for {name} <Arrow /></Link>
              </article>
            );
          })}
        </div>
        <Link className={styles.inlineLink} href="/pricing/#websites">Estimate Core and website costs <Arrow /></Link>
      </section>

      <section className={web.deliverySection} aria-labelledby="delivery-heading">
        <div>
          <h2 id="delivery-heading">From first conversation to launch.</h2>
          <p>Four steps, run remotely with your team. You check the scope, design and working site at each handoff.</p>
        </div>
        <ol className={web.timeline}>
          {delivery.map(([title, description], index) => (
            <li key={title} className={`${web.step} ${index < checkpoints.length ? web.review : ""}`}>
              <span className={web.node} aria-hidden="true">{index + 1}</span>
              <div className={web.stepBody}>
                <h3>{title}</h3>
                <p>{description}</p>
                {index < checkpoints.length ? (
                  <p className={web.checkpoint}>
                    <strong><span className={web.checkIcon} aria-hidden="true">✓</span> {checkpoints[index]}</strong>
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.process} aria-labelledby="website-faq-heading">
        <h2 id="website-faq-heading">Website FAQs</h2>
        <div className={web.faq}>
          {faq.map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <span className={web.indicator} aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`band ${styles.cta}`} aria-labelledby="website-start-heading">
        <div>
          <h2 id="website-start-heading">Ready to put your business in front of customers?</h2>
          <p>Tell us what you sell today, where you are based and how customers should reach you.</p>
        </div>
        <Link className="primary" href="/contact/?interest=websites">Discuss your website <Arrow /></Link>
      </section>
    </CompanyPage>
  );
}
