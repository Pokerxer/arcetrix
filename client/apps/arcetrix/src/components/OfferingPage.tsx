// Template for the three offering pages (/core, /drinksharbour, /websites).
// Copy lives in src/content/offerings.ts; structure notes in context/site-structure.md.
import Link from "next/link";
import { OFFERING_ORDER, OFFERINGS, type OfferingId } from "@/content/offerings";
import { Arrow, CONTACT_EMAIL, SiteFooter, SiteHeader, mailto } from "./site-chrome";

function Heading({ id, text }: { id: string; text: [string, string] }) {
  return <h2 id={id}>{text[0]}{text[1] && <><br/><em>{text[1]}</em></>}</h2>;
}

export default function OfferingPage({ id }: { id: OfferingId }) {
  const o = OFFERINGS[id];
  const others = OFFERING_ORDER.filter(other => other !== id).map(other => OFFERINGS[other]);

  return <div className="shell" id="top">
    <a className="skip" href="#main">Skip to content</a>
    <SiteHeader />
    <main id="main">
      <div className="band">
        <section className="page-hero" aria-labelledby="page-title">
          <div>
            <p className="label"><i/>{o.number} — {o.kind}</p>
            <h1 id="page-title">{o.title[0]}<em>{o.title[1]}</em></h1>
            <p className="intro">{o.lede}</p>
            <div className="actions">
              <a className="primary" href={o.primary.href} {...(o.primary.external ? { target: "_blank", rel: "noopener" } : {})}>
                {o.primary.label} <Arrow diagonal={o.primary.external}/>
              </a>
              <a className="simple" href={o.secondary.href}>{o.secondary.label} <Arrow/></a>
            </div>
          </div>
          <dl className="facts">
            {o.facts.map(([term, detail]) => <div key={term}><dt>{term}</dt><dd>{detail}</dd></div>)}
          </dl>
        </section>
        <nav className="switcher" aria-label="Arcetrix offerings">
          {OFFERING_ORDER.map(other => {
            const item = OFFERINGS[other];
            return <Link key={other} href={`/${other}/`} aria-current={other === id ? "page" : undefined}>
              <span>{item.number}</span>{item.name}
            </Link>;
          })}
        </nav>
      </div>

      <section id="features" className="section" aria-labelledby="features-title"><p className="label"><i/>What it covers</p>
        <div><Heading id="features-title" text={o.features.heading}/>
          <p>{o.features.intro}</p>
          <div className="offerings-wrap"><div className="feature-grid">
            {o.features.items.map(([title, copy], index) => <article key={title}>
              <span className="tag">{String(index + 1).padStart(2, "0")}</span><h3>{title}</h3><p>{copy}</p>
            </article>)}
          </div></div>
        </div>
      </section>

      <section className="section" aria-labelledby="steps-title"><p className="label"><i/>How it works</p>
        <div><Heading id="steps-title" text={o.steps.heading}/>
          <p>{o.steps.intro}</p>
          <ol className="steps">{o.steps.items.map(([title, copy]) => <li key={title}><h3>{title}</h3><p>{copy}</p></li>)}</ol>
        </div>
      </section>

      {o.examples && <section className="section" aria-labelledby="examples-title"><p className="label"><i/>In practice</p>
        <div><Heading id="examples-title" text={o.examples.heading}/>
          <div className="row-list">{o.examples.items.map(([title, copy]) => <article key={title}><h3>{title}</h3><p>{copy}</p></article>)}</div>
        </div>
      </section>}

      <section className="section" aria-labelledby="related-title"><p className="label"><i/>Works with</p>
        <div><h2 id="related-title">Part of one<br/><em>way of working.</em></h2>
          <p className="note">{o.note}</p>
          <div className="offerings-wrap"><div className="offerings">
            {others.map(other => <Link key={other.id} href={`/${other.id}/`}>
              <span className="tag">{other.number} — {other.kind}</span><h3>{other.name}</h3><p>{other.summary}</p><Arrow/>
            </Link>)}
          </div></div>
        </div>
      </section>

      <section id="contact" className="section contact" aria-labelledby="contact-title"><p className="label"><i/>Contact</p>
        <div><h2 id="contact-title">Talk to us about<br/><em>{o.name}.</em></h2>
          <p>Tell us a little about what you sell and where, and we&apos;ll reply by email.</p>
          <a className="primary" href={mailto(o.name)}>{CONTACT_EMAIL} <Arrow/></a>
        </div>
      </section>
    </main>
    <SiteFooter />
  </div>;
}
