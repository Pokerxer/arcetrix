import LocationView from '@/components/Venues/location-view';
import { loadVenueLocation, venueLocationMetadata } from '@/lib/venue/seo';

type LocationPageProps = {
  params: Promise<{ slug: string; locationSlug: string }>;
};

export async function generateMetadata({ params }: LocationPageProps) {
  const { slug, locationSlug } = await params;
  const location = await loadVenueLocation(slug, locationSlug);
  return venueLocationMetadata(location, true);
}

export default async function MenuPage({ params }: LocationPageProps) {
  const { slug, locationSlug } = await params;
  const venue = await loadVenueLocation(slug, locationSlug);
  return <LocationView venue={venue} menuOnly />;
}
