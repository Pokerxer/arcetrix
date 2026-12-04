import Image from 'next/image';
import Link from 'next/link';
import { PiArrowRight, PiClipboardText, PiFileText, PiPlus, PiTruck } from 'react-icons/pi';
import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import GuideStructuredData from '@/components/CommerceGuides/GuideStructuredData';
import { BusinessLink } from './_components/BusinessUI';

const businessPath = '/business';
const quotePath = '/business/requests/create';
const tradeLink = 'inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-[#b20202] underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b20202]';
const heading = 'Bulk Beverage Procurement in Nigeria';
const description = 'Request bulk drinks quotes for hotels, restaurants, bars, retailers and events in Nigeria. Upload a buying list and ask us to source missing items.';
const image = {
  url: '/images/party-drinks-abuja.webp',
  alt: 'Drinks served on an outdoor hospitality table',
};

const searchMetadata = guideMetadata(businessPath, heading, description);
export const metadata = {
  ...searchMetadata,
  openGraph: { ...searchMetadata.openGraph, images: [image] },
  twitter: { ...searchMetadata.twitter, images: [image] },
};

const buyers = [
  { title: 'Hotels, restaurants and bars', detail: 'Restock by the case and tell us which drinks you need on a regular basis.' },
  { title: 'Event planners', detail: 'Plan drinks around your guest count, budget and delivery date.' },
  { title: 'Retailers', detail: 'Request bulk quantities, specific brands and the bottle sizes your customers buy.' },
];
const steps = [
  { Icon: PiClipboardText, title: 'Build your purchasing list', description: 'Choose products from the catalogue, add custom items or upload your list. Include quantities and your preferred delivery date.' },
  { Icon: PiFileText, title: 'Review your quote', description: 'We check availability and pricing. Your quote sets out what we can source, the delivery charge and any proposed alternatives.' },
  { Icon: PiTruck, title: 'Confirm your order', description: 'Accept your quote and follow its payment terms. We arrange procurement and delivery after the required payment is verified.' },
];
const questions = [
  ['Do I need a business account?', 'Registration is free with your existing DrinksHarbour login. You can prepare a draft during review and send it once your organisation is approved.'],
  ['Can I request an item I cannot find in the shop?', 'Yes. Add a custom item and include the brand, size or packaging you need. We’ll confirm whether we can source it and at what price.'],
  ['What should I include in my drinks list?', 'List the drink, bottle size and quantity for each item. For cases, include bottles per case. Add your delivery city, required date and any substitutions you’d accept.'],
  ['When do I pay?', 'You can request and review a quote without payment. The quote shows the total, any delivery charges and the payment terms before you accept.'],
  ['Can I arrange regular supply or delivery outside Abuja?', 'Include your delivery location and preferred schedule in the request. We’ll confirm availability, delivery timing and costs in your quote.'],
];

export default function BusinessPage() {
  return (
    <article className="bg-white text-zinc-950">
      <GuideStructuredData path={businessPath} name="DrinksHarbour Business" description={description} />
      <section className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-9 sm:px-10 sm:py-12 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:py-16">
        <div>
          <p className="mb-3 text-sm font-semibold text-[#b20202]">DrinksHarbour Business</p>
          <h1 className="max-w-xl text-[clamp(2.35rem,6vw,4.5rem)] font-bold leading-[1.04] tracking-tight">{heading}</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-zinc-600 sm:mt-5 sm:text-lg">Send one buying list for your hotel, restaurant, bar, shop or event. We’ll check stock, source items outside the catalogue where possible and put together a quote with prices and delivery terms.</p>
          <div className="mt-6 grid items-center gap-3 min-[440px]:flex min-[440px]:flex-wrap">
            <BusinessLink href={quotePath}>Request Best Price <PiArrowRight aria-hidden /></BusinessLink>
            <BusinessLink href="/shop" tone="quiet">Browse products</BusinessLink>
          </div>
          <Link href="/business/dashboard" className={`mt-2 ${tradeLink}`}>Open business dashboard <PiArrowRight aria-hidden /></Link>
        </div>
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-zinc-100 lg:aspect-[5/4]">
          <Image alt={image.alt} src={image.url} fill preload sizes="(min-width: 1280px) 560px, (min-width: 1024px) 45vw, 100vw" className="object-cover" />
        </div>
      </section>

      <section className="border-y border-zinc-200 bg-zinc-50" aria-label="Quote and account terms">
        <ul className="mx-auto grid max-w-7xl divide-y divide-zinc-200 px-5 text-sm font-semibold text-zinc-800 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-10">
          {['Free business registration', 'Upload or build your buying list', 'Pay after accepting your quote'].map(term => <li key={term} className="py-3 sm:px-4 sm:py-4 sm:text-center">{term}</li>)}
        </ul>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-10 lg:py-14" aria-labelledby="process">
        <h2 id="process" className="text-2xl font-bold tracking-tight sm:text-3xl">How bulk ordering works</h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {steps.map(({ Icon, title, description }) => (
            <li key={title} className="rounded-xl border border-zinc-200 p-5">
              <Icon size={24} aria-hidden className="text-[#b20202]" />
              <h3 className="mt-3 text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-zinc-600">{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-zinc-200 bg-zinc-50" aria-labelledby="buyers">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-8 sm:px-10 lg:grid-cols-[1fr_2fr] lg:py-10">
          <h2 id="buyers" className="text-2xl font-bold tracking-tight sm:text-3xl">Who we supply</h2>
          <ul className="grid gap-4 sm:grid-cols-3 sm:gap-6">
            {buyers.map(({ title, detail }) => <li key={title} className="border-t border-zinc-200 pt-3">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-zinc-600">{detail}</p>
            </li>)}
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-10 lg:grid-cols-[1fr_1.25fr] lg:gap-14 lg:py-14" aria-labelledby="questions">
        <div>
          <h2 id="questions" className="text-2xl font-bold tracking-tight sm:text-3xl">Common questions</h2>
          <div className="mt-2 flex flex-wrap gap-x-4">
            <Link href="/authenticity-guarantee" className={tradeLink}>Authenticity guarantee</Link>
            <Link href="/bulk-drinks" className={tradeLink}>Compare case and bottle quantities</Link>
            <Link href="/shipping-info" className={tradeLink}>Delivery information</Link>
            <Link href="/contact" className={tradeLink}>Talk to our team <PiArrowRight aria-hidden /></Link>
          </div>
        </div>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question} className="group border-b border-zinc-200 py-1">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202] [&::-webkit-details-marker]:hidden">{question}<PiPlus aria-hidden className="shrink-0 text-[#b20202] group-open:rotate-45" /></summary>
              <p className="mb-3 mt-1 max-w-xl text-sm leading-6 text-zinc-600">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="border-t border-zinc-200 bg-zinc-50" aria-labelledby="quote-start">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-7 sm:px-10">
          <h2 id="quote-start" className="text-xl font-bold tracking-tight sm:text-2xl">Ready to build your drinks list?</h2>
          <div className="grid w-full gap-3 min-[440px]:flex min-[440px]:w-auto min-[440px]:flex-wrap">
            <BusinessLink href={quotePath}>Request Best Price <PiArrowRight aria-hidden /></BusinessLink>
            <BusinessLink href="/business/register" tone="quiet">Register your business</BusinessLink>
          </div>
        </div>
      </section>
    </article>
  );
}
