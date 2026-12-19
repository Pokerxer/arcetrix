import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CompanyPage } from "@/components/company/CompanyPage";
import { ContactForm } from "@/components/company/ContactForm";
import { Arrow, CONTACT_EMAIL, mailto, whatsapp, WHATSAPP_DISPLAY } from "@/components/site-chrome";
import styles from "@/components/company/company.module.css";
import contactStyles from "@/components/company/contact.module.css";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Contact Arcetrix | Core demos, website projects and support",
  description: "Contact Arcetrix from any country about an Arcetrix Core demo, a website project, international pricing, a partnership or help with an existing service.",
  path: "/contact/",
});

export default function ContactPage() {
  return (
    <CompanyPage>
      <section className={`band ${styles.hero} ${styles.contactHero}`} aria-labelledby="contact-heading">
        <p className={styles.kicker}>Contact Arcetrix</p>
        <h1 id="contact-heading">What can we help you with?</h1>
        <p className={styles.lede}>Ask about a Core demo or international pricing, start a website project, or reach out about a partnership or an existing service. We work with businesses in any country.</p>
      </section>
      <section className={contactStyles.contactLayout} aria-labelledby="enquiry-heading">
        <div>
          <h2 id="enquiry-heading">Tell us what you need.</h2>
          <p className={contactStyles.contactIntro}>Arcetrix turns your answers into a draft you review and send yourself — nothing goes out automatically.</p>
          <Suspense fallback={<p>Loading the enquiry form…</p>}>
            <ContactForm />
          </Suspense>
        </div>
        <aside className={contactStyles.contactSidebar} aria-labelledby="direct-contact-heading">
          <h2 id="direct-contact-heading">Contact us directly</h2>
          <div className={contactStyles.channelCard}>
            <h3>Email</h3>
            <p>Best for demos, project scopes and anything you want in writing.</p>
            <a className={styles.inlineLink} href={mailto()}>{CONTACT_EMAIL} <Arrow /></a>
          </div>
          <div className={contactStyles.channelCard}>
            <h3>WhatsApp</h3>
            <p>Opens a chat with our team — good for quick questions.</p>
            <a className={styles.inlineLink} href={whatsapp()} target="_blank" rel="noreferrer">{WHATSAPP_DISPLAY} <Arrow diagonal /></a>
          </div>
          <div className={contactStyles.channelCard}>
            <h3>DrinksHarbour orders</h3>
            <p>Delivery, returns or questions about a marketplace purchase are handled by DrinksHarbour support.</p>
            <a className={styles.inlineLink} href="https://www.drinksharbour.com/contact">Go to DrinksHarbour support <Arrow diagonal /></a>
          </div>
          <p className={contactStyles.sidebarNote}>Already a customer? The <Link href="/support/">support page</Link> routes each problem to the right team.</p>
        </aside>
      </section>
    </CompanyPage>
  );
}
