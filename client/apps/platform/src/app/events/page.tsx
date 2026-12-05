import Link from 'next/link';
import { fraunces } from '@/app/fonts';
import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import GuideStructuredData from '@/components/CommerceGuides/GuideStructuredData';
import OccasionWizard from '@/components/Occasions/wizard/OccasionWizard';
import { occasionPages } from '@/lib/commercialPages';

/*
 * /events — the drinks CALCULATOR intent ("how much to buy"), distinct from
 * /occasions (shop drinks by occasion). Same OccasionWizard as every occasion
 * page, own session slot, plus a short explanation of how the numbers are
 * worked out (from lib/wizardState.ts: PACE_MULTIPLIERS, bufferPct 10).
 */
const title = 'Event Drinks Calculator — How Much to Buy for Your Guests';
const description = 'Work out how many bottles of beer, wine, spirits, soft drinks and water your event needs from guest count and hours, then price them from live offers.';
export const metadata = guideMetadata('/events', title, description);

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d5b26b]';

const HOW = [
  { term: 'Guests', text: 'The total is split into adults and children using the occasion’s usual mix. Alcohol is sized for the adults who drink; children count towards soft drinks, juice and water only.' },
  { term: 'Hours and pace', text: 'Longer events need more. A relaxed crowd drinks about a quarter less than a mixed one, a lively crowd about a quarter more.' },
  { term: 'Drink types', text: 'Pick the types and categories your guests will actually drink. Each one gets its own line, and water is always planned.' },
  { term: 'Buffer', text: 'Every line includes a 10% buffer and rounds up to whole bottles, cans or cartons, so you do not run short on the night.' },
];

export default function EventsPage() {
  return <article className="bg-[#fcfaf8] text-gray-900">
    <GuideStructuredData path="/events" name="Event drinks calculator" description={description} />
    <header className="border-b border-gray-200 bg-[#163a30] text-white">
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-7 sm:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-white/65"><Link href="/" className={`py-2 hover:text-white ${focus}`}>Home</Link><span aria-hidden="true">/</span><span className="text-white">Event drinks calculator</span></nav>
        <h1 className={`${fraunces.className} mt-6 max-w-3xl text-[clamp(2.2rem,4.6vw,3.75rem)] font-medium leading-[1.05] tracking-tight`}>How much drink for your event?</h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">Enter your guests and hours, choose what they drink, and the calculator sizes every bottle, can and carton — then prices the list from live marketplace offers.</p>
      </div>
    </header>
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
      <OccasionWizard scope="events" title="Calculate the drinks for your event" />
    </div>
    <section aria-labelledby="how-heading" className="mx-auto max-w-7xl px-5 pb-16 sm:px-8">
      <div className="grid gap-10 border-t border-gray-200 pt-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <div>
          <h2 id="how-heading" className={`${fraunces.className} text-2xl font-medium sm:text-3xl`}>How the numbers are worked out</h2>
          <p className="mt-3 leading-7 text-gray-700">The same planner sizes every occasion on DrinksHarbour, so a 60-guest wedding gets the same numbers here as on the weddings page.</p>
          <p className="mt-6 text-sm font-semibold text-gray-900">Planning a specific occasion?</p>
          <ul className="mt-3 flex flex-wrap gap-3">
            {occasionPages.map(page => <li key={page.slug}><Link href={page.path} className={`inline-flex min-h-11 items-center rounded-full border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#163a30] hover:border-[#163a30] ${focus}`}>{page.label}</Link></li>)}
          </ul>
        </div>
        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {HOW.map(item => <div key={item.term} className="border-l-2 border-[#d5b26b] pl-4">
            <dt className="font-semibold text-gray-900">{item.term}</dt>
            <dd className="mt-1 text-sm leading-6 text-gray-700">{item.text}</dd>
          </div>)}
        </dl>
      </div>
    </section>
  </article>;
}
