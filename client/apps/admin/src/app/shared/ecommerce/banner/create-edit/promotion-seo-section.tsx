'use client';

/**
 * "Promotion page & SEO" — only for type 'promotional'. These fields feed the
 * storefront's /promotions/<slug> landing page (headline, body, <title>,
 * meta description, keywords). They are kept apart from title/subtitle/
 * description because the site's banner components overlay those on the
 * image; an image-only banner must stay text-free there.
 *
 * "Generate with AI" sends the banner image to POST /api/banner-ai/promotion-seo,
 * which reads the offer from the artwork and fills every field here.
 */

import { useEffect, useState } from 'react';
import { Button, Input, Textarea } from 'rizzui';
import {
  PiMegaphoneBold,
  PiSparkleBold,
  PiArrowSquareOutBold,
} from 'react-icons/pi';
import toast from 'react-hot-toast';
import type { BannerFormData } from '@/types/banner.types';
import { bannerService } from '@/services/banner.service';
import { CollapsibleSection } from './form-fields';
import { getCurrencySymbol } from '@/lib/currency';

const STOREFRONT = (
  process.env.NEXT_PUBLIC_PLATFORM_URL || 'https://drinksharbour.com'
).replace(/\/+$/, '');
const SEO_TITLE_SUFFIX = ' | DrinksHarbour';

function parseKeywords(text: string): string[] {
  return [
    ...new Set(
      text
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
    ),
  ].slice(0, 10);
}

function Counter({
  value,
  max,
  ideal,
}: {
  value: string;
  max: number;
  ideal?: [number, number];
}) {
  const n = value.length;
  const tone =
    n > max
      ? 'text-red-600'
      : ideal && n > 0 && (n < ideal[0] || n > ideal[1])
        ? 'text-amber-600'
        : 'text-gray-400';
  return (
    <span className={`text-xs tabular-nums ${tone}`}>
      {n}/{max}
    </span>
  );
}

export function PromotionSeoSection({
  formData,
  set,
  token,
}: {
  formData: BannerFormData;
  set: (field: keyof BannerFormData, value: any) => void;
  token: string;
}) {
  const [busy, setBusy] = useState(false);
  const [keywordText, setKeywordText] = useState(
    (formData.seoKeywords || []).join(', ')
  );

  // Follow outside changes (load, AI generation) without fighting the user's typing.
  const keywordKey = (formData.seoKeywords || []).join(',');
  useEffect(() => {
    if (parseKeywords(keywordText).join(',') !== keywordKey)
      setKeywordText((formData.seoKeywords || []).join(', '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keywordKey]);

  const imageUrl = formData.image?.url || formData.mobileImage?.url || '';
  const pageTitle = formData.pageTitle || '';
  const pageDescription = formData.pageDescription || '';
  const seoTitle = formData.seoTitle || '';
  const seoDescription = formData.seoDescription || '';
  const pageUrl = formData.slug
    ? `${STOREFRONT}/promotions/${formData.slug}`
    : '';

  async function generate() {
    if (!imageUrl && !formData.title && !formData.description) {
      toast.error(
        'Upload the banner image first, so the AI can read the offer'
      );
      return;
    }
    const hasCopy =
      pageTitle || pageDescription || seoTitle || seoDescription || keywordKey;
    if (
      hasCopy &&
      !window.confirm(
        'Replace the current promotion page copy and SEO with AI-generated text?'
      )
    )
      return;
    setBusy(true);
    try {
      const { data } = await bannerService.generatePromotionSeo(
        {
          imageUrl: imageUrl || undefined,
          title: formData.title || undefined,
          subtitle: formData.subtitle || undefined,
          description: formData.description || undefined,
          ctaText: formData.ctaText || undefined,
          ctaLink: formData.ctaLink || undefined,
        },
        token
      );
      set('pageTitle', data.pageTitle);
      set('pageDescription', data.pageDescription);
      set('seoTitle', data.seoTitle);
      set('seoDescription', data.seoDescription);
      set('seoKeywords', data.seoKeywords);
      toast.success('Generated. Check the offer details before saving.');
    } catch (error: any) {
      toast.error(error?.message || 'Could not generate promotion copy');
    } finally {
      setBusy(false);
    }
  }

  const previewTitle =
    (seoTitle || pageTitle || formData.title || 'Promotion') + SEO_TITLE_SUFFIX;
  const previewDescription =
    seoDescription ||
    pageDescription ||
    'Add a meta description so search results show what the offer is.';

  return (
    <CollapsibleSection
      icon={<PiMegaphoneBold className="h-4 w-4 text-white" />}
      iconBg="bg-gradient-to-br from-amber-500 to-orange-600"
      title="Promotion page & SEO"
      subtitle="Copy and search metadata for this banner's /promotions page. Not shown on the banner itself."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3">
          <p className="max-w-md text-sm text-amber-900">
            AI reads the banner image and writes the headline, description and
            SEO. It only states what the artwork shows. Check the offer details
            before saving.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={generate}
            isLoading={busy}
            disabled={busy || !token}
            className="gap-2"
          >
            <PiSparkleBold className="h-4 w-4" />
            Generate with AI
          </Button>
        </div>

        <Input
          label="Page headline"
          placeholder={`e.g. Spend ${getCurrencySymbol()}1.5M, get a Johnnie Walker Blue Label free`}
          value={pageTitle}
          maxLength={100}
          onChange={(e) => set('pageTitle', e.target.value)}
          suffix={<Counter value={pageTitle} max={100} />}
          helperText="The H1 on the promotion page. Leave empty to use the banner title."
        />
        <Textarea
          label="Page description"
          placeholder="What the offer is, which products qualify, how to get it."
          value={pageDescription}
          maxLength={1000}
          rows={4}
          onChange={(e) => set('pageDescription', e.target.value)}
          helperText={`${pageDescription.length}/1000`}
        />
        <Input
          label="SEO title"
          placeholder="Shown in Google and browser tabs"
          value={seoTitle}
          maxLength={60}
          onChange={(e) => set('seoTitle', e.target.value)}
          suffix={<Counter value={seoTitle} max={45} ideal={[20, 45]} />}
          helperText={`"${SEO_TITLE_SUFFIX.trim()}" is added after it. Aim for 45 characters or fewer.`}
        />
        <Textarea
          label="Meta description"
          placeholder="The search-result snippet: the offer plus a reason to click"
          value={seoDescription}
          maxLength={160}
          rows={2}
          onChange={(e) => set('seoDescription', e.target.value)}
          helperText={`${seoDescription.length}/160 (aim for 120–155)`}
        />
        <Input
          label="Keywords"
          placeholder="blue label promo abuja, johnnie walker deal"
          value={keywordText}
          onChange={(e) => {
            setKeywordText(e.target.value);
            set('seoKeywords', parseKeywords(e.target.value));
          }}
          helperText="Comma-separated, up to 10."
        />

        <div className="rounded-xl border border-gray-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            Search result preview
          </p>
          <p className="mt-2 truncate text-xs text-gray-600">
            {pageUrl || `${STOREFRONT}/promotions/…`}
          </p>
          <p className="mt-0.5 truncate text-lg leading-snug text-[#1a0dab]">
            {previewTitle}
          </p>
          <p className="mt-0.5 line-clamp-2 text-sm text-gray-700">
            {previewDescription}
          </p>
          {pageUrl ? (
            <a
              href={pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              Open the promotion page
              <PiArrowSquareOutBold className="h-4 w-4" />
            </a>
          ) : (
            <p className="mt-3 text-xs text-gray-500">
              The page link appears after the banner is saved. It is live while
              the banner is active.
            </p>
          )}
        </div>
      </div>
    </CollapsibleSection>
  );
}
