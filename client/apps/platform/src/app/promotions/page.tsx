import Link from 'next/link';
import { PiArrowRightBold, PiGiftBold } from 'react-icons/pi';
import { fraunces } from '@/app/fonts';
import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import GuideStructuredData from '@/components/CommerceGuides/GuideStructuredData';
import { getPromotions, promotionLabel, type Promotion } from './promotions-data';

// Banners change from the admin dashboard and are tenant-scoped by host.
export const dynamic = 'force-dynamic';

export const metadata = guideMetadata(
  '/promotions',
  'Promotions & Offers',
  'Current DrinksHarbour promotions: deals on wine, spirits and champagne, delivered across Abuja. 18+. While stocks last.',
);

const heroPattern = 'repeating-linear-gradient(135deg, rgba(215,178,107,0.12) 0px, rgba(215,178,107,0.12) 1px, transparent 1px, transparent 9px)';

/** One line under the card title: the SEO snippet is written to sell the click. */
function teaser(banner: Promotion) {
  return banner.seoDescription?.trim() || banner.subtitle?.trim() || banner.pageDescription?.trim() || '';
}

function PromotionCard({ banner }: { banner: Promotion }) {
  const label = promotionLabel(banner);
  const image = banner.image?.url ? banner.image : banner.mobileImage;
  return (
    <li>
      <Link
        href={`/promotions/${encodeURIComponent(banner.slug!)}`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#0c1a3a]/10 bg-white shadow-[0_8px_40px_-24px_rgba(12,26,58,0.28)] transition hover:-translate-y-0.5 hover:border-[#d5b26b] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d5b26b]"
      >
        <div className="relative aspect-[16/9] overflow-hidden bg-[#0c1a3a]">
          {image?.url ? (
            <picture>
              {banner.image?.url && banner.mobileImage?.url && (
                <source media="(max-width: 767px)" srcSet={banner.mobileImage.url} />
              )}
              <img src={image.url} alt={image.alt || label} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
            </picture>
          ) : (
            <div className="grid h-full place-items-center text-[#e4c894]" style={{ backgroundImage: heroPattern }}>
              <PiGiftBold className="h-10 w-10" aria-hidden="true" />
            </div>
          )}
        </div>
        <div className="flex flex-1 items-start justify-between gap-3 p-5">
          <div>
            <h2 className="text-lg font-bold leading-snug text-gray-900">{label}</h2>
            {teaser(banner) && <p className="mt-1 line-clamp-2 text-sm leading-6 text-gray-600">{teaser(banner)}</p>}
          </div>
          <PiArrowRightBold className="mt-1 h-4 w-4 shrink-0 text-[#9a7a35] transition group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
      </Link>
    </li>
  );
}

export default async function PromotionsPage() {
  const promotions = (await getPromotions()).filter(banner => banner.slug);
  return (
    <article className="bg-[#fcfaf8] text-gray-900">
      <GuideStructuredData
        path="/promotions"
        name="Promotions & Offers"
        description="Current DrinksHarbour promotions on wine, spirits and champagne."
        collectionItems={promotions.map(banner => ({ name: promotionLabel(banner), url: `/promotions/${encodeURIComponent(banner.slug!)}` }))}
      />
      <header className="overflow-hidden bg-[#0c1a3a] text-white" style={{ backgroundImage: heroPattern }}>
        <div className="container mx-auto max-w-6xl px-4 pb-12 pt-9">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-white/65"><Link href="/" className="py-2 underline-offset-4 hover:text-white hover:underline">Home</Link><span aria-hidden="true">/</span><span className="text-white">Promotions</span></nav>
          <p className="mt-8 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#e4c894]"><span className="h-px w-8 bg-[#d5b26b]" aria-hidden="true" />Current offers · 18+</p>
          <h1 className={`${fraunces.className} mt-4 max-w-3xl text-4xl font-medium leading-[1.08] sm:text-5xl`}>Promotions &amp; offers</h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-white/75 sm:text-lg sm:leading-8">Every deal running on DrinksHarbour right now, in one place. Open an offer for the details, then shop it.</p>
        </div>
      </header>
      <div className="container mx-auto max-w-6xl px-4 pb-14 pt-10">
        {promotions.length > 0 ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {promotions.map(banner => <PromotionCard key={banner._id} banner={banner} />)}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#0c1a3a]/20 bg-white px-6 py-14 text-center">
            <PiGiftBold className="mx-auto h-10 w-10 text-[#9a7a35]" aria-hidden="true" />
            <h2 className={`${fraunces.className} mt-4 text-2xl font-medium`}>No promotions running right now</h2>
            <p className="mx-auto mt-2 max-w-md leading-7 text-gray-600">New offers land often. In the meantime, browse the full shop.</p>
            <Link href="/shop" className="mt-6 inline-flex min-h-12 items-center gap-3 rounded-full bg-[#0c1a3a] px-6 py-3 text-sm font-bold text-white hover:bg-[#16295a]">Browse the shop<PiArrowRightBold aria-hidden="true" /></Link>
          </div>
        )}
      </div>
    </article>
  );
}
