import Link from 'next/link';
import { PiGiftBold, PiShoppingBagBold, PiWhatsappLogoBold, PiSealCheckBold, PiArrowRightBold } from 'react-icons/pi';
import { fraunces } from '@/app/fonts';
import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import GuideStructuredData from '@/components/CommerceGuides/GuideStructuredData';
import { buildWhatsAppUrl } from '@/components/WhatsApp/whatsappLink';

// Retailer promotion run by DrinksHarbour (owner-confirmed 2026-12-04).
// Ads link here: Google requires the advertised offer to be visible on the
// landing page. Keep the terms below in step with what staff actually honour.
const path = '/promotions/blue-label-reward';
const title = 'Spend ₦1.5M, Get a Free Johnnie Walker Blue Label';
const description = 'Spend ₦1,500,000 on qualifying Johnnie Walker, Cîroc, Don Julio, Tanqueray, Baileys, The Singleton, Black & White or Casamigos and get a Johnnie Walker Blue Label 70cl free. 18+. While stocks last.';
export const metadata = guideMetadata(path, title, description);

const heroPattern = 'repeating-linear-gradient(135deg, rgba(215,178,107,0.12) 0px, rgba(215,178,107,0.12) 1px, transparent 1px, transparent 9px)';

const brands = [
  { name: 'Johnnie Walker', slug: 'johnnie-walker' },
  { name: 'Cîroc', slug: 'ciroc' },
  { name: 'Don Julio', slug: 'don-julio' },
  { name: 'Tanqueray', slug: 'tanqueray' },
  { name: 'Baileys', slug: 'baileys' },
  { name: 'The Singleton', slug: 'the-singleton' },
  { name: 'Black & White', slug: 'black-white' },
  { name: 'Casamigos', slug: 'casamigos' },
];

const steps = [
  { icon: PiShoppingBagBold, title: 'Shop the qualifying brands', text: 'Add ₦1,500,000 or more of the brands below — mix and match any of them.' },
  { icon: PiWhatsappLogoBold, title: 'Tell us you are claiming', text: 'Message us on WhatsApp with your order number (or order with us there directly) so we can add your reward.' },
  { icon: PiGiftBold, title: 'Your Blue Label arrives with the order', text: 'We confirm the qualifying total and deliver one Johnnie Walker Blue Label 70cl free with your bottles.' },
];

const terms = [
  'Open to customers aged 18 and over. Age is checked on delivery.',
  'Qualifying spend is ₦1,500,000 or more on products from the brands listed on this page, in a single order, after any discounts and excluding delivery fees.',
  'One free Johnnie Walker Blue Label Blended Scotch Whisky 70cl per qualifying order. The reward has no cash value and cannot be exchanged.',
  'Limited time and while stocks last. DrinksHarbour may end the promotion when reward stock runs out.',
  'If a qualifying order is cancelled, refunded or reduced below ₦1,500,000, the reward is cancelled or must be returned.',
  'This is a retailer promotion run by DrinksHarbour. Please drink responsibly.',
];

const claimUrl = buildWhatsAppUrl('Hi DrinksHarbour! I want to claim the Blue Label Reward (spend ₦1.5M). My order / list: ');

export default function BlueLabelRewardPage() {
  return (
    <article className="bg-[#fcfaf8] text-gray-900">
      <GuideStructuredData path={path} name={title} description={description} />
      <header className="overflow-hidden bg-[#0c1a3a] text-white" style={{ backgroundImage: heroPattern }}>
        <div className="container mx-auto max-w-5xl px-4 pb-12 pt-9">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-white/65"><Link href="/" className="py-2 underline-offset-4 hover:text-white hover:underline">Home</Link><span aria-hidden="true">/</span><span className="text-white">Blue Label Reward</span></nav>
          <p className="mt-8 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#e4c894]"><span className="h-px w-8 bg-[#d5b26b]" aria-hidden="true" />Limited-time reward · 18+</p>
          <h1 className={`${fraunces.className} mt-4 max-w-3xl text-4xl font-medium leading-[1.08] sm:text-5xl`}>Spend ₦1,500,000. Get a Johnnie Walker Blue Label free.</h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">Stock up on Johnnie Walker, Cîroc, Don Julio, Tanqueray, Baileys, The Singleton, Black &amp; White or Casamigos. Reach ₦1,500,000 in one order and we add a bottle of Johnnie Walker Blue Label 70cl — free, delivered with your order.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={claimUrl} data-wa-placement="promo_blue_label" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#25D366] px-6 py-3 text-sm font-bold text-white hover:bg-[#1ebe5b]"><PiWhatsappLogoBold className="h-5 w-5" aria-hidden="true" />Claim on WhatsApp</a>
            <a href="#brands" className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#d5b26b] px-6 py-3 text-sm font-bold text-[#0c1a3a] hover:bg-[#e4c894]">Shop qualifying brands<PiArrowRightBold aria-hidden="true" /></a>
          </div>
        </div>
      </header>
      <div className="container mx-auto max-w-5xl px-4">
        <section className="mt-12" aria-labelledby="how">
          <h2 id="how" className={`${fraunces.className} text-3xl font-medium`}>How to get your Blue Label</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, title: stepTitle, text }, index) => (
              <li key={stepTitle} className="rounded-2xl border border-[#0c1a3a]/10 bg-white p-6 shadow-[0_8px_40px_-24px_rgba(12,26,58,0.28)]">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f3ead6] text-[#0c1a3a]"><Icon className="h-6 w-6" aria-hidden="true" /></span>
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9a7a35]">Step {index + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{stepTitle}</h3>
                <p className="mt-2 text-sm leading-6 text-gray-700">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section id="brands" className="mt-12 scroll-mt-24" aria-labelledby="brands-title">
          <h2 id="brands-title" className={`${fraunces.className} text-3xl font-medium`}>Qualifying brands</h2>
          <p className="mt-3 max-w-3xl leading-7 text-gray-700">Any bottle from these brands counts toward your ₦1,500,000.</p>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {brands.map(brand => (
              <li key={brand.slug}>
                <Link href={`/brands/${brand.slug}`} className="flex min-h-16 items-center justify-between gap-2 rounded-xl border border-[#0c1a3a]/10 bg-white px-4 py-3 font-semibold hover:border-[#d5b26b] hover:bg-[#fbf6ec]">{brand.name}<PiArrowRightBold className="h-4 w-4 text-[#9a7a35]" aria-hidden="true" /></Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="mt-12 rounded-2xl bg-[#0c1a3a] p-6 text-white sm:p-8" style={{ backgroundImage: heroPattern }}>
          <div className="flex items-center gap-3"><PiSealCheckBold className="h-6 w-6 text-[#e4c894]" aria-hidden="true" /><h2 className="text-2xl font-bold">Genuine bottles only</h2></div>
          <p className="mt-3 max-w-3xl leading-7 text-white/75">Every qualifying bottle and the Blue Label reward come through our <Link href="/authenticity-guarantee" className="font-semibold underline underline-offset-4">authenticity guarantee</Link>: authorised distributors, vetted sellers, age-verified delivery.</p>
        </section>
        <section id="terms" className="mt-12 pb-12 scroll-mt-24" aria-labelledby="terms-title">
          <h2 id="terms-title" className="text-2xl font-bold">Terms &amp; conditions</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 leading-7 text-gray-700">
            {terms.map(term => <li key={term}>{term}</li>)}
          </ol>
        </section>
      </div>
    </article>
  );
}
