import type { Metadata } from 'next';
import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import VenuesDirectory from '@/components/Venues/VenuesDirectory';
import VenueDirectory from '@/components/Venues/venue-directory';

const url = `${publicSiteOrigin()}/venues`;
const title = 'Find Venues & Request a Table in Nigeria | DrinksHarbour';
const description = 'Explore venues in Nigeria on DrinksHarbour. Check venue details and send a table request for your group where booking is available.';

export const metadata: Metadata = {
  title: { absolute: title }, description,
  alternates: { canonical: url, languages: { 'en-NG': url, 'x-default': url } },
  openGraph: {
    type: 'website', url, title, description, siteName: 'DrinksHarbour',
    images: [{ url: '/og-default.jpg', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/og-default.jpg'] },
};

export default async function VenuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  if (process.env.VENUE_EXPERIENCE_ENABLED !== 'true') return <VenuesDirectory />;
  return <VenueDirectory query={await searchParams} />;
}
