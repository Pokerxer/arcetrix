'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PiArrowLeft, PiArrowRight, PiArrowUpRight } from 'react-icons/pi';
import { fraunces } from '@/app/fonts';

const occasions = [
  {
    label: 'Gifts',
    href: '/occasions/gifting',
    image: '/images/drinks-gifting-abuja.webp',
    heading: 'Send a drinks gift in Abuja',
    detail: 'Champagne, whisky, wine and non-alcoholic gifts with a personal message.',
    action: 'Send a gift',
  },
  {
    label: 'Weddings',
    href: '/occasions/weddings',
    image: '/images/wedding-drinks-abuja.webp',
    heading: 'Wedding drinks in Abuja',
    detail: 'Shop for your reception or send us your guest count and drinks list.',
    action: 'Shop wedding drinks',
  },
  {
    label: 'Parties',
    href: '/occasions/house-parties',
    image: '/images/party-drinks-abuja.webp',
    heading: 'Party drinks in Abuja',
    detail: 'Beer, wine and mixers for birthdays and house parties.',
    action: 'Shop party drinks',
  },
];

const trackId = 'home-occasions-slides';
const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c1d1d]';
const arrowClass = `grid size-11 shrink-0 place-items-center rounded-full border border-[#dec6b6] text-[#571419] hover:bg-[#f2dfd7] disabled:opacity-40 ${focusRing}`;

export default function OccasionHomeLinks() {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  function goTo(index: number) {
    const viewport = track.current;
    if (!viewport) return;
    viewport.scrollTo({ left: index * viewport.clientWidth });
  }

  return (
    <section
      aria-labelledby="home-occasions-title"
      aria-roledescription="carousel"
      className="bg-[#fffaf2] py-7 sm:py-10"
    >
      <div className="container mx-auto px-4 sm:px-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="home-occasions-title" className={`${fraunces.className} text-2xl font-semibold tracking-tight text-[#351014] sm:text-4xl`}>
            Shop by occasion
          </h2>
          <Link href="/occasions" className={`inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#571419] underline decoration-[#dec6b6] underline-offset-4 hover:decoration-current ${focusRing}`}>
            View all occasions <PiArrowUpRight aria-hidden="true" />
          </Link>
        </div>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Choose an occasion" className="flex flex-wrap gap-1 sm:gap-2">
            {occasions.map(({ label }, index) => (
              <button
                key={label}
                type="button"
                aria-label={`Show ${label.toLowerCase()}`}
                aria-controls={trackId}
                aria-pressed={active === index}
                onClick={() => goTo(index)}
                className={`min-h-11 rounded-full border px-3 text-sm font-semibold sm:px-5 ${focusRing} ${active === index
                  ? 'border-[#571419] bg-[#571419] text-white'
                  : 'border-[#dec6b6] text-[#571419] hover:bg-[#f2dfd7]'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Browse occasions" className="flex gap-1.5">
            <button type="button" aria-label="Previous occasion" aria-controls={trackId} disabled={active === 0} onClick={() => goTo(active - 1)} className={arrowClass}>
              <PiArrowLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Next occasion" aria-controls={trackId} disabled={active === occasions.length - 1} onClick={() => goTo(active + 1)} className={arrowClass}>
              <PiArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          id={trackId}
          ref={track}
          onScroll={({ currentTarget }) => {
            const { scrollLeft, clientWidth } = currentTarget;
            if (clientWidth) setActive(Math.max(0, Math.min(occasions.length - 1, Math.round(scrollLeft / clientWidth))));
          }}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl border border-[#dec6b6] bg-[#f7eadc] [scrollbar-width:none] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden"
        >
          {occasions.map(({ label, href, image, heading, detail, action }) => (
            <article key={href} aria-roledescription="slide" aria-label={label} className="grid w-full shrink-0 snap-start md:grid-cols-[1fr_1.4fr]">
              <div className="relative aspect-[2.3] bg-[#d6b99f] md:order-last md:aspect-auto">
                <Image src={image} alt="" fill sizes="(min-width: 768px) 58vw, 100vw" className="object-cover" />
              </div>
              <div className="flex flex-col items-start justify-center px-5 py-6 sm:px-8 md:min-h-64 lg:px-12 lg:py-10">
                <h3 className={`${fraunces.className} text-2xl font-semibold leading-tight text-[#351014] lg:text-4xl`}>{heading}</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-stone-700 sm:text-base">{detail}</p>
                <Link href={href} className={`mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#571419] px-5 text-sm font-bold text-white hover:bg-[#351014] ${focusRing}`}>
                  {action} <PiArrowUpRight aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
