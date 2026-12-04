import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import { withSocialMetadata } from '@/lib/socialMetadata';
import type { Metadata } from 'next';

const BASE_URL = publicSiteOrigin();
const url = `${BASE_URL}/vendors/register`;

export const metadata: Metadata = withSocialMetadata({
  title: { absolute: 'Sell Drinks Online in Nigeria | DrinksHarbour' },
  description: 'Apply to sell drinks on DrinksHarbour. Learn how to set up a storefront, list beverages and manage inventory and customer orders in Nigeria.',
  robots: { index: true, follow: true },
  alternates: { canonical: url, languages: { 'en-NG': url, 'x-default': url } },
});

const BREADCRUMB_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
    { '@type': 'ListItem', position: 2, name: 'Vendors', item: `${BASE_URL}/vendors` },
    { '@type': 'ListItem', position: 3, name: 'Become a Vendor', item: `${BASE_URL}/vendors/register` },
  ],
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_SCHEMA) }} />
      {children}
    </>
  );
}
