import { normalizeDescription } from '@/lib/seoDescription';
import { buildPageTitle } from '@/lib/seoTitle';
import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import { withSocialMetadata } from '@/lib/socialMetadata';
import { assertVenueHost, publicVenueGet } from './server';
import { locationPath, type VenueLocation } from './types';

export const venuePath = (slug: string) => `/venues/${encodeURIComponent(slug)}`;

export async function loadVenueLocation(slug: string, locationSlug: string) {
  await assertVenueHost(slug);
  return publicVenueGet<VenueLocation>(`/${encodeURIComponent(slug)}/${encodeURIComponent(locationSlug)}`);
}

export function venueMetadata(path: string, title: string, description: string) {
  const canonical = `${publicSiteOrigin()}${path}`;
  return withSocialMetadata({
    title: { absolute: buildPageTitle(title, 'DrinksHarbour') },
    description: normalizeDescription(description, '', { expandShortCopy: false }),
    alternates: { canonical },
  });
}

export function venueLocationMetadata(location: VenueLocation, menuOnly = false) {
  const name = location.name === location.tenant.name
    ? location.name
    : `${location.name} at ${location.tenant.name}`;
  if (menuOnly && !location.menu?.sections.some(section => section.items.length > 0)) {
    return { title: 'Venue Menu', robots: { index: false, follow: true } };
  }
  return venueMetadata(
    `${locationPath(location)}${menuOnly ? '/menu' : ''}`,
    `${name} ${menuOnly ? 'Drinks Menu' : 'Hours & Details'}`,
    menuOnly
      ? `Browse the drinks menu at ${name}. Check serving sizes, listed prices and availability.`
      : `View hours and venue details for ${name}${location.tenant.city ? ` in ${location.tenant.city}` : ''}.${location.bookingMode === 'request' ? ' Check how to request a table.' : ''}`,
  );
}
