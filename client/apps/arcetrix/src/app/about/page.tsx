import type { Metadata } from "next";
import Link from "next/link";
import { CompanyPage } from "@/components/company/CompanyPage";
import HeroArt from "@/components/HeroArt";
import { Arrow } from "@/components/site-chrome";
import styles from "@/components/company/company.module.css";
import aboutStyles from "@/components/company/about.module.css";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "About Arcetrix | Business management software and websites",
  description: "Arcetrix makes Arcetrix Core business management software, designs websites for businesses in any country, and runs DrinksHarbour, a marketplace in Nigeria.",
  path: "/about/",
});

const businesses = [
  { title: "Arcetrix Core", role: "Business operations", href: "/core/", description: "Business owners and staff use Core to manage products, stock, sales, invoicing and reporting." },
  { title: "DrinksHarbour", role: "Beverage marketplace · Nigeria", href: "/drinksharbour/", description: "Shoppers in Nigeria discover and buy drinks through the DrinksHarbour marketplace. Beverage businesses manage eligible listings and fulfil requests using Core." },
  { title: "Website design & management", role: "Your own online channel", href: "/websites/", description: "Arcetrix designs and runs websites under each business’s own brand and domain, for businesses in any country, built on the Core the business already runs." },
];

/* Worked example — facts only, from context/example-retailer-flow.md and context/company.md.
   Illustrative, not a customer story: no invented customers, numbers or testimonials. */
const workedExample = {
  steps: [
    {
      channel: "Arcetrix Core",
      title: "The team maintains its catalogue in Core",
      text: "Products, bottle and case prices, barcodes and stock by location sit in one workspace. The team chooses what to make available to each sales channel.",
    },
    {
      channel: "Any sales channel",
      title: "Customers order through the channel they choose",
      text: "A sale arrives through the shop point of sale, the retailer’s branded website or the DrinksHarbour marketplace. Core identifies the channel and records or reserves stock at the relevant location.",
    },
    {
      channel: "Arcetrix Core",
      title: "Staff work from the same operations workspace",
      text: "The team sees where orders came from and fulfils them from the relevant location. Marketplace customers get updates from DrinksHarbour; direct customers from the retailer’s own site.",
    },
  ],
  ownership: [
    ["Arcetrix Core", "The software the business uses behind the scenes. Customers never see it."],
    ["DrinksHarbour", "The marketplace brand shoppers buy through — even when the vendor processes the order in Core."],
    ["The retailer’s website", "The business’s own brand and domain, designed and maintained by Arcetrix."],
  ],
} as const;

export default function AboutPage() {
  return (
    <CompanyPage>
      <section className={`band ${styles.hero} ${styles.aboutHero}`} aria-labelledby="about-heading">
        <div>
          <p className={styles.kicker}>About Arcetrix</p>
          <h1 id="about-heading">We build the tools businesses use to run and sell.</h1>
          <p className={styles.lede}>Arcetrix is the technology company behind Arcetrix Core, business management software for retailers, wholesalers, showrooms, bars and restaurants. We also design and manage websites for businesses in any country, and run DrinksHarbour, our beverage marketplace in Nigeria.</p>
        </div>
        <HeroArt />
      </section>

      <section className={styles.section} aria-labelledby="company-work-heading">
        <div className={styles.sectionHeading}>
          <h2 id="company-work-heading">From the stockroom to the customer.</h2>
          <p>A business can use one offering or connect them around the way its team works.</p>
        </div>
        <div className={styles.formats}>
          {businesses.map(({ title, role, href, description }) => (
            <article className={styles.companyCard} key={href}>
              <p className={styles.kicker}>{role}</p>
              <h3>{title}</h3>
              <p>{description}</p>
              <Link className={styles.inlineLink} href={href}>Explore {title} <Arrow /></Link>
            </article>
          ))}
        </div>
      </section>

      <section className={aboutStyles.aboutSection} aria-labelledby="ownership-heading">
        <div className={styles.sectionHeading}>
          <h2 id="ownership-heading">Give each team and customer the right place to work.</h2>
          <p>Consider a beverage retailer in Nigeria with two shops and a warehouse that sells in its shop, through its own website and on DrinksHarbour. A business elsewhere works the same way with its shop and website.</p>
        </div>
        <div className={aboutStyles.workedPanel}>
          <p className={aboutStyles.workedTag}>Worked example — illustrative, not a customer story</p>
          <ol className={aboutStyles.flowList}>
            {workedExample.steps.map(({ channel, title, text }) => (
              <li className={aboutStyles.flowItem} key={title}>
                <div>
                  <p className={aboutStyles.flowChannel}>{channel}</p>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className={aboutStyles.workedTag}>Who owns the customer experience</p>
          <dl className={aboutStyles.flowLegend}>
            {workedExample.ownership.map(([name, note]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{note}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={`band ${styles.cta}`} aria-labelledby="about-contact-heading">
        <div>
          <h2 id="about-contact-heading">Talk to us about your business.</h2>
          <p>Tell us what you run today and which part of the work you want to improve.</p>
        </div>
        <Link className="primary" href="/contact/">Contact Arcetrix <Arrow /></Link>
      </section>
    </CompanyPage>
  );
}
