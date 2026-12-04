import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import { withSocialMetadata } from '@/lib/socialMetadata';
import type { Metadata } from 'next';

const BASE_URL = publicSiteOrigin();
const description = 'Find beverage stores on DrinksHarbour. Search by store name or location, then open a storefront to browse drinks, prices and availability.';

export const metadata: Metadata = withSocialMetadata({
  title: { absolute: 'Beverage Stores in Nigeria | DrinksHarbour' },
  description,
  alternates: { canonical: `${BASE_URL}/vendors` },
});

const collectionJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Vendors — DrinksHarbour',
  description,
  url: `${BASE_URL}/vendors`,
  provider: { '@type': 'Organization', name: 'DrinksHarbour', url: BASE_URL },
  inLanguage: 'en-NG',
};

const breadcrumbJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
    { '@type': 'ListItem', position: 2, name: 'Vendors', item: `${BASE_URL}/vendors` },
  ],
};

export default function VendorsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      {children}
    </>
  );
}
