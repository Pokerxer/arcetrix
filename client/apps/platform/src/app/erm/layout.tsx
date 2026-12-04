import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import { withSocialMetadata } from '@/lib/socialMetadata';
import type { Metadata } from 'next';

const BASE_URL = publicSiteOrigin();
const url = `${BASE_URL}/erm`;

export const metadata: Metadata = withSocialMetadata({
  title: { absolute: 'Beverage Inventory & POS Software | DrinksHarbour' },
  description: 'Manage beverage stock, sales, invoices and customer records in DrinksHarbour ERM. Explore inventory, POS and reporting tools for businesses in Nigeria.',
  robots: { index: true, follow: true },
  alternates: { canonical: url, languages: { 'en-NG': url, 'x-default': url } },
});

const BREADCRUMB_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
    { '@type': 'ListItem', position: 2, name: 'ERM', item: `${BASE_URL}/erm` },
  ],
};

export default function ErmLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(BREADCRUMB_SCHEMA) }}
      />
      {children}
    </>
  );
}
