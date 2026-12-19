import type { Metadata } from "next";
import Link from "next/link";
import { CompanyPage } from "@/components/company/CompanyPage";
import { Arrow, mailto, whatsapp } from "@/components/site-chrome";
import company from "@/components/company/company.module.css";
import styles from "@/components/company/support.module.css";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Arcetrix support | Help with Core, websites and payments",
  description: "Get help with Arcetrix Core, a managed website, a project deposit or billing, or a DrinksHarbour order. Find the right support path for the service you use.",
  path: "/support/",
});

export default function SupportPage() {
  return (
    <CompanyPage>
      <section className={`band ${company.hero}`} aria-labelledby="support-heading">
        <div>
          <p className={company.kicker}>Arcetrix support</p>
          <h1 id="support-heading">Start with the service you’re using.</h1>
          <p className={company.lede}>Core users, managed-website clients and marketplace shoppers each have a direct path. For payment questions, keep your Arcetrix reference handy.</p>
        </div>
        <nav className={styles.jumpPanel} aria-label="Support paths">
          <p className={styles.jumpLabel}>Jump to</p>
          <a href="#core-support">Core workspace <Arrow /></a>
          <a href="#website-support">Managed website <Arrow /></a>
          <a href="#marketplace-support">Marketplace order <Arrow diagonal /></a>
          <a href="#payment-help">Deposit or billing <Arrow /></a>
        </nav>
      </section>

      <section className={styles.hubSection} aria-labelledby="support-paths-heading">
        <div className={company.sectionHeading}>
          <h2 id="support-paths-heading">Pick the path that matches your question.</h2>
          <p>Each route reaches the team or tool that can act on it, so nothing waits in the wrong inbox.</p>
        </div>
        <div className={styles.paths}>
          <article className={styles.pathCard} id="core-support">
            <p className={company.kicker}>Arcetrix Core</p>
            <h3>Using the Core workspace</h3>
            <ul className={styles.pathList}>
              <li><strong>Workspace access.</strong> Ask your business’s workspace administrator to verify your role and your shop or warehouse access.</li>
              <li><strong>Subscription, invoices or renewals.</strong> Open Settings → Billing in Core.</li>
              <li><strong>Still stuck.</strong> Email Core support with your business name, the affected screen and the time you noticed the issue.</li>
            </ul>
            <a className={styles.action} href={mailto("Arcetrix Core support")}>Email Core support <Arrow /></a>
            <p className={styles.pathNote}>Keep your password and login codes private — support will never ask for them.</p>
          </article>

          <article className={styles.pathCard} id="website-support">
            <p className={company.kicker}>Managed website</p>
            <h3>Your Arcetrix-managed site</h3>
            <ul className={styles.pathList}>
              <li><strong>Changes and fixes.</strong> Email website support with your domain, the page affected and the change you need.</li>
              <li><strong>Site or checkout outage.</strong> Include when it started and what visitors see.</li>
              <li><strong>Planned updates.</strong> Include the copy, images or product changes and your target date, so the work can be checked against your care plan.</li>
            </ul>
            <a className={styles.action} href={mailto("Arcetrix website support")}>Email website support <Arrow /></a>
          </article>

          <article className={styles.pathCard} id="marketplace-support">
            <p className={company.kicker}>DrinksHarbour order</p>
            <h3>A marketplace purchase</h3>
            <ul className={styles.pathList}>
              <li><strong>Delivery, order changes or refunds.</strong> Contact DrinksHarbour support with the order number and a description of what happened.</li>
              <li><strong>An order made on a business’s own website.</strong> Use that website’s support details.</li>
            </ul>
            <a className={styles.action} href="https://www.drinksharbour.com/contact/">Go to DrinksHarbour support <Arrow diagonal /></a>
          </article>
        </div>
      </section>

      <section className={styles.hubSection} id="payment-help" aria-labelledby="payment-help-heading">
        <div className={styles.paymentPanel}>
          <div>
            <p className={company.kicker}>Payments</p>
            <h2 id="payment-help-heading">Website deposit or billing question.</h2>
            <p className={styles.panelLede}>Website deposits run through Arcetrix checkout, and your Arcetrix reference is the key to every check below.</p>
          </div>
          <div>
            <ol className={styles.paymentSteps}>
              <li>
                <div><strong>Check a deposit first.</strong> <Link href="/checkout/return/">Open the payment status page</Link> and enter your reference. If Kora shows a pending payment or your bank reports a debit, check your reference again before attempting another payment.</div>
              </li>
              <li>
                <div><strong>Then contact payment support.</strong> Email or open WhatsApp with your business name, the payment date and your reference.</div>
              </li>
              <li>
                <div><strong>Read the terms.</strong> The payments and refunds policy explains deposits, balances and refunds.</div>
              </li>
            </ol>
            <div className={styles.paymentActions}>
              <a className={styles.action} href={mailto("Arcetrix website payment help")}>Email payment support <Arrow /></a>
              <a className={styles.action} href={whatsapp("Hello Arcetrix, I need help with a website payment.")} target="_blank" rel="noreferrer">Open WhatsApp <Arrow diagonal /></a>
              <Link className={styles.action} href="/payments-policy/">Payments and refunds policy <Arrow /></Link>
            </div>
            <p className={styles.pathNote}>Keep full card numbers, banking passwords and one-time codes private — support will never ask for them.</p>
          </div>
        </div>
      </section>

      <p className={styles.closing}>Not sure which path fits? <Link href="/contact/">Write to the team</Link> and describe what is happening.</p>
    </CompanyPage>
  );
}
