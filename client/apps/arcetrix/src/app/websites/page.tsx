import type { Metadata } from "next";
import Link from "next/link";
import { CompanyPage } from "@/components/company/CompanyPage";
import { WebsitePreview } from "@/components/company/WebsitePreview";
import { Arrow } from "@/components/site-chrome";
import { WEBSITE_PLANS } from "@/content/website-pricing";
import styles from "@/components/company/company.module.css";
import web from "./websites.module.css";

export const metadata: Metadata = {
  title: "Managed websites for Arcetrix Core | Arcetrix",
  description: "Arcetrix builds and manages branded websites for businesses running Arcetrix Core. Your catalogue, prices and availability flow from your Core workspace, and orders and quote requests come back to your staff.",
  alternates: { canonical: "/websites/" },
};

/** The Core connection, from published service facts — this is the spine of the page. */
const coreFlow = [
  {
    label: "From your Core workspace",
    text: "Update products, prices and availability in your Core workspace. The site displays what you approve for this channel.",
  },
  {
    label: "Back into Core",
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
  ["Does my website need Arcetrix Core?", "The standard packages are designed for businesses already running Core. Your site displays the products, prices and availability you approve in your workspace, and orders or enquiries flow back to your staff. If your setup is different, custom terms are set in your proposal."],
  ["Can I use my existing domain?", "Yes. We can plan the launch around your existing domain or help you set up a new one under your business name."],
  ["What if I need more pages or products?", "We can scope a custom project for a larger catalogue, advanced integrations or customer journeys beyond the standard packages."],
  ["Who handles my online orders?", "Your business manages its customer relationships and fulfilment. Orders and quote requests from the site flow into Core for your staff to handle."],
  ["When do I pay?", "After you approve the scope for a standard package, you can pay a 50% build deposit through Arcetrix checkout. The balance is due after you approve the site and before launch. Monthly care starts at launch. Custom project terms are set in your proposal."],
] as const;

export default function WebsitesPage() {
  return (
    <CompanyPage>
      <section className={`band ${styles.hero} ${web.heroGrid}`} aria-labelledby="websites-heading">
        <div>
          <p className={styles.kicker}>Arcetrix Core add-on</p>
          <h1 id="websites-heading">Already running Core? Add your website.</h1>
          <p className={styles.lede}>We design, build and look after a branded website for your business — your brand and domain, fed by the products, prices and availability you already maintain in Core.</p>
          <div className={styles.actions}>
            <Link className="primary" href="/contact/?interest=websites">Discuss your website <Arrow /></Link>
            <Link className="simple" href="/pricing/#websites">View packages <Arrow /></Link>
          </div>
        </div>
        <WebsitePreview />
      </section>

      <section className={`band ${web.spineSection}`} aria-labelledby="integration-heading">
        <div>
          <h2 id="integration-heading">Your Core workspace is the back office. Your website is the front.</h2>
          <Link className={`${styles.inlineLink} ${web.bandLink}`} href="/core/">Explore Arcetrix Core <Arrow /></Link>
        </div>
        <div className={web.spinePoints}>
          {coreFlow.map(({ label, text }) => (
            <div key={label} className={web.point}>
              <h3>{label}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="formats-heading">
        <div className={styles.sectionHeading}>
          <h2 id="formats-heading">Pick the shape of your site.</h2>
          <p>Three standard packages built and managed on top of your Core workspace — choose by how customers find you, ask questions and buy.</p>
        </div>
        <div className={web.formatGrid}>
          {WEBSITE_PLANS.map(({ id, name, summary, pages, catalogueEntries, careHours }, index) => (
            <article key={id} className={web.formatCard}>
              <span className={web.formatIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <h3>{name}</h3>
              <p>{summary}</p>
              <dl className={web.formatFacts}>
                <div><dt>Pages</dt><dd>Up to {pages}</dd></div>
                {catalogueEntries > 0 ? <div><dt>Catalogue</dt><dd>{catalogueEntries} entries</dd></div> : null}
                <div><dt>Care</dt><dd>{careHours} {careHours === 1 ? "hour" : "hours"} / month</dd></div>
                <div><dt>Into Core</dt><dd>{intoCore[id]}</dd></div>
              </dl>
              <Link className={`${styles.inlineLink} ${web.cardLink}`} href={`/checkout/?plan=${id}`}>Review {name} deposit <Arrow /></Link>
            </article>
          ))}
        </div>
        <Link className={styles.inlineLink} href="/pricing/#websites">Compare website packages <Arrow /></Link>
      </section>

      <section className={web.deliverySection} aria-labelledby="delivery-heading">
        <div>
          <h2 id="delivery-heading">From first conversation to launch.</h2>
          <p>Adding a managed site to your existing Core operations, in four steps — you check the scope, design and working site at each handoff.</p>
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
          <h2 id="website-start-heading">Ready to put your Core in front of customers?</h2>
          <p>Tell us what you sell today and how customers should reach you.</p>
        </div>
        <Link className="primary" href="/contact/?interest=websites">Discuss your website <Arrow /></Link>
      </section>
    </CompanyPage>
  );
}
