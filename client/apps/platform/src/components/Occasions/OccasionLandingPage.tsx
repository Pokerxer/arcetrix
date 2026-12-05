import Link from 'next/link';
import type { CSSProperties } from 'react';
import { fraunces } from '@/app/fonts';
import type { CommercialPage } from '@/lib/commercialPages';
import type { OccasionId } from '@/lib/occasionBrief';
import { getOccasionSubpages } from '@/lib/occasions';
import { exampleLabel, examplePour, isLandingSlug, landingContent, landingQuestions, type LandingSlug } from '@/lib/occasionLanding';
import GuideStructuredData from '@/components/CommerceGuides/GuideStructuredData';
import OccasionWizard from './wizard/OccasionWizard';

/*
 * An occasion page (/occasions/weddings, /corporate, /house-parties,
 * /gifting): hero with a "pour sheet" worked example → the same 7-step
 * calculator as /occasions (preset, own session slot) → the written guide,
 * questions, shop links and nested guides. Colours come from
 * lib/occasionLanding.ts as CSS variables (--occ-*), so no dynamic Tailwind.
 */

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--occ-accent)]';
const sectionId = (index: number) => `guide-${index + 1}`;

function PourSheet({ slug }: { slug: LandingSlug }) {
  const pour = examplePour(slug);
  if (!pour) return null;
  const { lines, caption } = pour;
  const gifts = !pour.plan;
  return <figure className="relative rounded-sm bg-[var(--occ-wash)] text-[var(--occ-ink)] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)] lg:rotate-[1.2deg]">
    <div className="h-2 bg-[radial-gradient(circle_at_6px_0,transparent_5px,var(--occ-wash)_5.5px)] bg-[length:12px_8px] -translate-y-2" aria-hidden="true" />
    <figcaption className="px-6 pb-4 pt-2">
      <p className="text-[10px] font-bold uppercase tracking-[0.24em] opacity-60">Pour sheet · worked example</p>
      <p className={`${fraunces.className} mt-2 text-xl font-medium leading-snug`}>{exampleLabel(slug)}</p>
      <p className="mt-1 text-xs leading-5 opacity-70">{caption}</p>
    </figcaption>
    <ul className="border-t border-dashed border-black/20 px-6 py-4 text-sm">
      {lines.map(line => <li key={line.key} className="flex items-baseline gap-2 py-1">
        <span className="shrink-0">{line.label}</span>
        <span className="min-w-4 flex-1 border-b border-dotted border-black/20" aria-hidden="true" />
        <span className="shrink-0 font-semibold tabular-nums">{line.quantity}</span>
        <span className="w-9 shrink-0 text-right text-[11px] tabular-nums opacity-60">{line.unit}</span>
      </li>)}
    </ul>
    <p className="border-t border-dashed border-black/20 px-6 py-3 text-[11px] leading-5 opacity-70">{gifts ? `Drinks chosen: ${lines.map(line => line.label.toLowerCase()).join(', ')}. Worked out by the planner below — set your own groups and drinks.` : 'Worked out by the planner below. Change the guests, hours or pace to size your own event.'}</p>
  </figure>;
}

function GiftBrief({ items }: { items: string[] }) {
  return <figure className="rounded-sm bg-[var(--occ-wash)] p-6 text-[var(--occ-ink)] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)] lg:rotate-[-1.2deg]">
    <p className="text-[10px] font-bold uppercase tracking-[0.24em] opacity-60">Gift card · before you choose</p>
    <p className={`${fraunces.className} mt-2 text-xl font-medium`}>Have these ready</p>
    <ul className="mt-4 space-y-3 border-t border-dashed border-black/20 pt-4 text-sm">
      {items.map(item => <li key={item} className="flex gap-3"><span className="mt-0.5 h-4 w-4 shrink-0 rounded-[3px] border border-black/40" aria-hidden="true" />{item}</li>)}
    </ul>
  </figure>;
}

export default function OccasionLandingPage({ page }: { page: CommercialPage }) {
  const slug = page.slug as LandingSlug;
  if (!isLandingSlug(slug)) throw new Error(`No landing content for ${page.slug}`);
  const content = landingContent(slug);
  const questions = landingQuestions(slug);
  const guides = getOccasionSubpages(page.slug);
  const { theme } = content;
  const vars = { '--occ-deep': theme.deep, '--occ-accent': theme.accent, '--occ-wash': theme.wash, '--occ-ink': theme.ink } as CSSProperties;
  const onPage = [
    ...page.sections.map((section, index) => ({ href: `#${sectionId(index)}`, label: section.heading })),
    { href: '#questions', label: 'Common questions' },
    { href: '#shop', label: content.shopHeading },
    ...(guides.length ? [{ href: '#guides', label: content.guidesHeading }] : []),
  ];

  return <article className="bg-[#fcfaf8] text-gray-900" style={vars}>
    {/* CollectionPage ItemList = the guide links shown at the foot of the page. */}
    <GuideStructuredData path={page.path} name={page.heading} description={page.description}
      collectionItems={guides.map(guide => ({ name: guide.title, url: `${page.path}/${guide.slug}` }))} />

    <header className="overflow-hidden bg-[var(--occ-deep)] text-white">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-14 pt-7 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:pb-20">
        <div>
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-white/65">
            <Link href="/" className={`py-2 hover:text-white ${focus}`}>Home</Link><span aria-hidden="true">/</span>
            <Link href="/occasions" className={`py-2 hover:text-white ${focus}`}>Occasions</Link><span aria-hidden="true">/</span>
            <span className="text-white">{page.label}</span>
          </nav>
          <p className="mt-8 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--occ-accent)]">{content.eyebrow}</p>
          <h1 className={`${fraunces.className} mt-4 max-w-2xl text-[clamp(2.4rem,5.2vw,4.25rem)] font-medium leading-[1.04] tracking-tight`}>{page.heading}</h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">{page.intro}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="#occasion-planner" className={`inline-flex min-h-12 items-center rounded-full bg-[var(--occ-accent)] px-6 py-3 text-sm font-bold text-[var(--occ-ink)] transition hover:brightness-105 ${focus}`}>Plan your drinks</a>
            <a href="#guide" className={`inline-flex min-h-12 items-center text-sm font-semibold text-white/85 underline decoration-white/30 underline-offset-4 hover:text-white ${focus}`}>Read the guide</a>
          </div>
          <p className="mt-6 text-xs leading-5 text-white/50">Quantities only — prices come from live marketplace offers in the planner. Alcohol is for adults 18+.</p>
        </div>
        <div className="mx-auto w-full max-w-md">
          {examplePour(slug) ? <PourSheet slug={slug} /> : <GiftBrief items={page.checklist} />}
        </div>
      </div>
    </header>

    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
      <OccasionWizard occasion={slug as OccasionId} scope={slug} title={content.plannerTitle} />
    </div>

    <div id="guide" className="mx-auto grid max-w-7xl scroll-mt-28 gap-10 px-5 pb-16 sm:px-8 lg:grid-cols-[230px_1fr] lg:gap-16">
      <nav aria-label="On this page" className="hidden lg:block">
        <div className="sticky top-28 border-l-2 border-[var(--occ-accent)] pl-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gray-500">On this page</p>
          <ul className="mt-3 space-y-2 text-sm">
            {onPage.map(item => <li key={item.href}><a href={item.href} className={`text-gray-700 hover:text-[var(--occ-deep)] ${focus}`}>{item.label}</a></li>)}
          </ul>
        </div>
      </nav>

      <div className="max-w-3xl">
        {page.sections.map((section, index) => <section key={section.heading} id={sectionId(index)} className="scroll-mt-28 border-t border-gray-200 py-8 first:border-t-0 first:pt-0">
          <h2 className={`${fraunces.className} text-2xl font-medium sm:text-3xl`}>{section.heading}</h2>
          <p className="mt-3 text-[17px] leading-8 text-gray-700">{section.text}</p>
        </section>)}

        <section id="questions" aria-labelledby="questions-heading" className="scroll-mt-28 border-t border-gray-200 py-8">
          <h2 id="questions-heading" className={`${fraunces.className} text-2xl font-medium sm:text-3xl`}>Common questions</h2>
          <div className="mt-5 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
            {questions.map((item, index) => <details key={item.question} open={index === 0} className="group px-5 py-1">
              <summary className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-gray-900 [&::-webkit-details-marker]:hidden ${focus}`}>
                {item.question}
                <span className="text-lg leading-none text-[var(--occ-deep)] transition group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true">+</span>
              </summary>
              <p className="pb-4 leading-7 text-gray-700">{item.answer}</p>
            </details>)}
          </div>
        </section>

        <section id="shop" aria-labelledby="shop-heading" className="scroll-mt-28 border-t border-gray-200 py-8">
          <h2 id="shop-heading" className={`${fraunces.className} text-2xl font-medium sm:text-3xl`}>{content.shopHeading}</h2>
          <p className="mt-2 text-sm text-gray-600">Already know what you want? Compare sizes and sellers in the shop.</p>
          <ul className="mt-5 flex flex-wrap gap-3">
            {page.shelves.map(link => <li key={link.href}><Link href={link.href} className={`inline-flex min-h-11 items-center rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-[var(--occ-deep)] transition hover:border-[var(--occ-deep)] ${focus}`}>{link.label}</Link></li>)}
          </ul>
        </section>

        {guides.length > 0 && <section id="guides" aria-labelledby="guides-heading" className="scroll-mt-28 border-t border-gray-200 pt-8">
          <h2 id="guides-heading" className={`${fraunces.className} text-2xl font-medium sm:text-3xl`}>{content.guidesHeading}</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            {guides.map(guide => <li key={guide.slug}>
              <Link href={`${page.path}/${guide.slug}`} className={`group flex h-full flex-col rounded-xl border border-gray-200 bg-white p-5 transition hover:border-[var(--occ-deep)] ${focus}`}>
                <span className="font-semibold text-gray-900 group-hover:text-[var(--occ-deep)]">{guide.title}</span>
                <span className="mt-2 text-sm leading-6 text-gray-600">{guide.description}</span>
                <span className="mt-auto pt-4 text-sm font-semibold text-[var(--occ-deep)]">Read the guide →</span>
              </Link>
            </li>)}
          </ul>
        </section>}
      </div>
    </div>
  </article>;
}
