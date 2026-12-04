import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import { withSocialMetadata } from './socialMetadata';

const images: Record<string, { url: string; alt: string }> = {
  weddings: { url: '/images/wedding-drinks-abuja.webp', alt: 'Sparkling wine flutes on a wedding reception table' },
  gifting: { url: '/images/drinks-gifting-abuja.webp', alt: 'A bottle with a gift note and ribbon' },
  'house-parties': { url: '/images/party-drinks-abuja.webp', alt: 'Iced drinks and a hibiscus pitcher on a house party table' },
};

/** Use approved occasion imagery while retaining each topic's own search snippet. */
export function occasionMetadata(occasion: string, path: string, title: string, description: string) {
  const metadata = guideMetadata(path, title, description);
  const image = images[occasion];
  if (!image) return metadata;
  return withSocialMetadata({
    ...metadata,
    openGraph: { ...metadata.openGraph, images: [image] },
    twitter: { ...metadata.twitter, card: 'summary_large_image', images: [image.url] },
  });
}
