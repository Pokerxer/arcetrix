import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getOccasionPage, occasionPages } from '@/lib/commercialPages';
import OccasionLandingPage from '@/components/Occasions/OccasionLandingPage';
import { occasionMetadata } from '@/lib/occasionMetadata';

type Props = { params: Promise<{ occasion: string }> };

export function generateStaticParams() {
  return occasionPages.map(page => ({ occasion: page.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getOccasionPage((await params).occasion);
  if (!page) return { title: 'Occasion not found', robots: { index: false, follow: false } };
  return occasionMetadata(page.slug, page.path, page.title, page.description);
}

/** Every occasion page plans with the /occasions calculator (OccasionLandingPage). */
export default async function OccasionPage({ params }: Props) {
  const page = getOccasionPage((await params).occasion);
  if (!page) notFound();
  return <OccasionLandingPage page={page} />;
}
