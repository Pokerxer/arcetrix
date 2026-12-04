import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PiArrowRightBold, PiCalendarBlankBold, PiSealCheckBold, PiTruckBold, PiIdentificationCardBold } from 'react-icons/pi';
import { fraunces } from '@/app/fonts';
import { GUIDE_ORIGIN, guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import { jsonLdHtml } from '@/lib/jsonld';
import { BannerClickArea } from '@/components/Banner/banner-link';
import { getPromotionBySlug, getPromotions, promotionCtaText, promotionEyebrow, promotionIsClickable, promotionLabel, type Promotion } from '../promotions-data';

// Static routes such as /promotions/blue-label-reward take precedence over this one.
export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ slug: string }> };

const heroPattern = 'repeating-linear-gradient(135deg, rgba(215,178,107,0.12) 0px, rgba(215,178,107,0.12) 1px, transparent 1px, transparent 9px)';
const assurances = [
  { icon: PiSealCheckBold, title: 'Genuine bottles', text: 'Authorised distributors and vetted sellers only.' },
  { icon: PiTruckBold, title: 'Delivered in Abuja', text: 'Fast delivery from our Maitama store.' },
  { icon: PiIdentificationCardBold, title: '18+ only', text: 'ID checked on delivery.' },
];
const dateFormat = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' });

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

function schedule(banner: Promotion) {
  const start = formatDate(banner.startDate);
  const end = formatDate(banner.endDate);
  if (start && end) return `Runs ${start} – ${end}`;
  if (end) return `Ends ${end}`;
  if (start) return `Started ${start}`;
  return null;
}

/** Body copy: the admin's page description, else the banner's own description. */
function bodyCopy(banner: Promotion) {
  return banner.pageDescription?.trim() || banner.description?.trim() || '';
}

function clip(text: string, max: number) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' ') > max * 0.6 ? cut.lastIndexOf(' ') : cut.length)}…`;
}

function metaDescription(banner: Promotion) {
  return banner.seoDescription?.trim() || clip(bodyCopy(banner) || banner.subtitle?.trim() || '', 160)
    || `${promotionLabel(banner)}: a current DrinksHarbour promotion with delivery in Abuja. 18+. While stocks last.`;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const banner = await getPromotionBySlug(slug);
  if (!banner) return { title: 'Promotion not found', robots: { index: false } };
  const title = banner.seoTitle?.trim() || promotionLabel(banner);
  const base = guideMetadata(`/promotions/${encodeURIComponent(slug)}`, title, metaDescription(banner));
  const imageUrl = banner.image?.url || banner.mobileImage?.url;
  const imageAlt = banner.image?.alt || promotionLabel(banner);
  return {
    ...base,
    ...(banner.seoKeywords?.length ? { keywords: banner.seoKeywords } : {}),
    // Share previews show the promotion artwork, not the generic site card.
    ...(imageUrl ? {
      openGraph: { ...base.openGraph, images: [{ url: imageUrl, alt: imageAlt }] },
      twitter: { ...base.twitter, images: [imageUrl] },
    } : {}),
  };
}

export default async function PromotionPage({ params }: Params) {
  const { slug } = await params;
  const banner = await getPromotionBySlug(slug);
  if (!banner) notFound();

  const label = promotionLabel(banner);
  const image = banner.image?.url ? banner.image : banner.mobileImage;
  const hasLink = Boolean(banner.ctaLink && banner.ctaLink !== '#');
  // Only the fields the client link component needs cross the server/client boundary.
  const linkData = { _id: banner._id, ctaLink: banner.ctaLink || undefined, linkType: banner.linkType, imageClickable: banner.imageClickable, title: banner.title };
  const when = schedule(banner);
  const body = bodyCopy(banner);
  const url = `${GUIDE_ORIGIN}/promotions/${encodeURIComponent(slug)}`;
  const structuredData = [
    {
      '@context': 'https://schema.org', '@type': 'WebPage', url, inLanguage: 'en-NG',
      name: banner.seoTitle?.trim() || label, description: metaDescription(banner),
      ...(image?.url ? { primaryImageOfPage: { '@type': 'ImageObject', url: image.url } } : {}),
      ...(banner.updatedAt ? { dateModified: banner.updatedAt } : {}),
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: GUIDE_ORIGIN },
        { '@type': 'ListItem', position: 2, name: 'Promotions', item: `${GUIDE_ORIGIN}/promotions` },
        { '@type': 'ListItem', position: 3, name: label, item: url },
      ],
    },
  ];

  // Up to three other live promotions, same order as the grid.
  const others = (await getPromotions()).filter(other => other._id !== banner._id && other.slug).slice(0, 3);
  const ctaText = promotionCtaText(banner);
  const eyebrow = promotionEyebrow(banner);

  const artwork = image?.url ? (
    <picture>
      {banner.image?.url && banner.mobileImage?.url && (
        <source media="(max-width: 767px)" srcSet={banner.mobileImage.url} />
      )}
      <img src={image.url} alt={image.alt || label} className="block h-auto w-full" />
    </picture>
  ) : null;

  return (
    <article className="bg-[#fcfaf8] text-gray-900">
      {structuredData.map((schema, index) => <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(schema) }} />)}
      <header className="overflow-hidden bg-[#0c1a3a] text-white" style={{ backgroundImage: heroPattern }}>
        <div className="container mx-auto max-w-6xl px-4 pb-12 pt-6 lg:pb-16">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-white/65">
            <Link href="/" className="py-2 underline-offset-4 hover:text-white hover:underline">Home</Link><span aria-hidden="true">/</span>
            <Link href="/promotions" className="py-2 underline-offset-4 hover:text-white hover:underline">Promotions</Link><span aria-hidden="true">/</span>
            <span className="line-clamp-1 text-white">{label}</span>
          </nav>
          <div className={`mt-6 grid items-center gap-8 ${artwork ? 'lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12' : ''}`}>
            {artwork && (
              <div className="overflow-hidden rounded-2xl bg-white/5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
                {promotionIsClickable(banner)
                  ? <BannerClickArea banner={linkData} ariaLabel={ctaText} className="block transition hover:opacity-95">{artwork}</BannerClickArea>
                  : artwork}
              </div>
            )}
            <div>
              <p className="flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.2em] text-[#e4c894]"><span className="h-px w-8 bg-[#d5b26b]" aria-hidden="true" />{eyebrow} · 18+</p>
              <h1 className={`${fraunces.className} mt-4 text-3xl font-medium leading-[1.1] sm:text-4xl lg:text-[2.6rem]`}>{label}</h1>
              {banner.subtitle && <p className="mt-4 text-base leading-7 text-white/80 sm:text-lg">{banner.subtitle}</p>}
              {body && <p className="mt-4 whitespace-pre-line text-[15px] leading-7 text-white/75">{body}</p>}
              {when && <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white/85"><PiCalendarBlankBold className="h-4 w-4 text-[#e4c894]" aria-hidden="true" />{when}</p>}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                {hasLink && (
                  <BannerClickArea banner={linkData} ariaLabel={ctaText} className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#d5b26b] px-7 py-3 text-sm font-bold text-[#0c1a3a] hover:bg-[#e4c894]">
                    <span aria-hidden="true">{ctaText}</span><PiArrowRightBold aria-hidden="true" />
                  </BannerClickArea>
                )}
                <Link href="/promotions" className="inline-flex min-h-12 items-center rounded-full border border-white/25 px-6 py-3 text-sm font-semibold text-white hover:border-[#d5b26b] hover:bg-white/5">All promotions</Link>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto max-w-6xl px-4 pb-14">
        <ul className="-mt-6 grid gap-3 rounded-2xl border border-[#0c1a3a]/10 bg-white p-4 shadow-[0_8px_40px_-24px_rgba(12,26,58,0.28)] sm:grid-cols-3 sm:p-5">
          {assurances.map(({ icon: Icon, title: assuranceTitle, text }) => (
            <li key={assuranceTitle} className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f3ead6] text-[#0c1a3a]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span><span className="block text-sm font-bold">{assuranceTitle}</span><span className="block text-sm leading-6 text-gray-600">{text}</span></span>
            </li>
          ))}
        </ul>

        {others.length > 0 && (
          <section className="mt-12" aria-labelledby="more-promotions">
            <div className="flex items-end justify-between gap-4">
              <h2 id="more-promotions" className={`${fraunces.className} text-2xl font-medium sm:text-3xl`}>More promotions</h2>
              <Link href="/promotions" className="text-sm font-semibold text-[#9a7a35] underline-offset-4 hover:underline">See all</Link>
            </div>
            <ul className="mt-5 grid gap-4 sm:grid-cols-3">
              {others.map(other => {
                const otherImage = other.image?.url ? other.image : other.mobileImage;
                return (
                  <li key={other._id}>
                    <Link href={`/promotions/${encodeURIComponent(other.slug!)}`} className="group block overflow-hidden rounded-2xl border border-[#0c1a3a]/10 bg-white hover:border-[#d5b26b]">
                      <div className="aspect-[16/9] overflow-hidden bg-[#0c1a3a]">
                        {otherImage?.url && <img src={otherImage.url} alt={otherImage.alt || promotionLabel(other)} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />}
                      </div>
                      <p className="line-clamp-2 p-4 text-sm font-bold leading-snug">{promotionLabel(other)}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <p className="mt-10 text-xs leading-6 text-gray-500">For customers aged 18 and over; age is checked on delivery. Offers run while stocks last. Please drink responsibly.</p>
      </div>
    </article>
  );
}
