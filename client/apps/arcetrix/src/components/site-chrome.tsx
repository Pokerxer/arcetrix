import Link from "next/link";
import SectionNav from "./SectionNav";

export const CONTACT_EMAIL = "contact@arcetrix.com";
export const mailto = (subject?: string) =>
  `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;

/** Arcetrix WhatsApp (given by the owner 2026-12-04). Display form and wa.me digits. */
export const WHATSAPP_DISPLAY = "+234 704 800 4020";
const WHATSAPP_DIGITS = "2347048004020";
export const whatsapp = (text?: string) =>
  `https://wa.me/${WHATSAPP_DIGITS}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export function Mark() {
  return <svg viewBox="0 0 44 38" width="37" height="32" fill="currentColor" aria-hidden="true"><path d="M0 35 18 3h9L9 35zm15 0 10-18 5 9-5 9zm15-1 4-8 6 9H30z"/></svg>;
}

export function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <span aria-hidden="true" className="arrow">{diagonal ? "↗" : "→"}</span>;
}

export function SiteHeader() {
  return <div className="band glass-bar"><header className="site-header">
    <Link className="brand" href="/" aria-label="Arcetrix home"><Mark/>Arcetrix</Link>
    <SectionNav />
    {/* Plain <a>: next/link prevents default, and ContactDialog ignores prevented clicks. */}
    <a className="header-action" href="/contact/?interest=core" data-contact="demo">Book a demo <Arrow/></a>
  </header></div>;
}

const footerGroups = [
  { title: "Explore", links: [
    ["/core/", "Arcetrix Core"], ["/drinksharbour/", "DrinksHarbour"], ["/websites/", "Website design"],
    ["/solutions/", "Solutions"], ["/pricing/", "Pricing"],
  ] },
  { title: "Company", links: [["/about/", "About Arcetrix"], ["/contact/", "Contact"], ["/support/", "Support"]] },
  { title: "Policies", links: [["/privacy/", "Privacy"], ["/terms/", "Terms of use"], ["/payments-policy/", "Payments and refunds"]] },
];

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="site-footer-grid">
      <div className="site-footer-company">
        <Link className="brand" href="/"><Mark/>Arcetrix</Link>
        <p className="site-footer-tagline">Business software, beverage marketplace and managed websites.</p>
        <a href={mailto()}>{CONTACT_EMAIL}</a>
      </div>
      {footerGroups.map(({ title, links }) => (
        <section aria-label={title} key={title}>
          <h2>{title}</h2>
          <ul>{links.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
        </section>
      ))}
    </div>
    <div className="site-footer-bottom"><span>© {new Date().getUTCFullYear()} Arcetrix</span><a href="#top">Back to top ↑</a></div>
  </footer>;
}
