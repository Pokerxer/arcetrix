import Link from 'next/link';
import type { CommercialPage } from '@/lib/commercialPages';
import { occasionJourney } from '@/lib/occasionJourney';

type Props = { page?: CommercialPage; briefHref?: string };

/** Public buying guidance; a request remains a human-reviewed enquiry. */
export default function OccasionBuyingSteps({ page, briefHref = '#occasion-planner' }: Props) {
  const journey = occasionJourney(page?.slug ?? '');
  return <section aria-label="How to arrange your drinks order" className="border-y border-[#dfcfb8] bg-[#fff8ec]">
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      <p className="text-xs font-bold uppercase tracking-widest text-[#7c1d1d]">Choose · Send your brief · Confirm</p>
      <h2 className="mt-3 max-w-3xl font-serif text-3xl text-[#351014]">{page ? journey.heading : 'A drinks plan for every occasion'}</h2>
      <ol className="mt-6 grid gap-6 text-sm leading-6 text-gray-700 md:grid-cols-3">
        <li><h3 className="font-bold text-gray-950">1. Choose your drinks</h3><p className="mt-2">Browse bottles, sizes and current prices. Include non-alcoholic choices and note any acceptable alternatives.</p></li>
        <li><h3 className="font-bold text-gray-950">2. Share what matters</h3><p className="mt-2">{journey.intro} Sign in to send a brief and keep your conversation with the team.</p></li>
        <li><h3 className="font-bold text-gray-950">3. Review before you pay</h3><p className="mt-2">Our team confirms available bottles, quantities, packaging options and delivery arrangements. Review the final total before ordering.</p></li>
      </ol>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href={briefHref} className="inline-flex min-h-12 items-center rounded-full bg-[#7c1d1d] px-6 py-3 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7c1d1d]">Send your {journey.brief === 'occasion' ? 'drinks' : journey.brief} brief</Link>
        <Link href="/authenticity-guarantee" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#7c1d1d] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">Read our authenticity guarantee</Link>
      </div>
      <p className="mt-4 text-xs leading-6 text-gray-600">Sending a brief does not reserve stock or place an order. Alcoholic drinks require an adult buyer and recipient aged 18 or over.</p>
    </div>
  </section>;
}
