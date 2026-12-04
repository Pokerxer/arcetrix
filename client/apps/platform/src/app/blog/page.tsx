import { Suspense } from 'react';
import BlogIndexClient from './BlogIndexClient';
import { publicSiteOrigin } from '@/lib/publicSiteOrigin';
import type { Metadata } from 'next';
import { getPosts } from './api';
import SeoContextBlock from '@/components/SEO/SeoContextBlock';
import { jsonLdHtml } from '@/lib/jsonld';

const BASE_URL  = publicSiteOrigin();
const SITE_NAME = 'DrinksHarbour';

const TITLE = 'Drinks Guides & Cocktail Recipes | DrinksHarbour';
const DESCRIPTION = 'Explore whisky, wine and spirits guides, tasting notes and cocktail recipes from DrinksHarbour. Find ideas for choosing and serving drinks in Nigeria.';

export const revalidate = 300;

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    'drinks blog Nigeria', 'whisky tasting notes', 'cocktail recipes Nigeria',
    'wine guide Nigeria', 'spirits guide Africa', 'how to drink whisky',
    'best wines Nigeria', 'DrinksHarbour blog', 'Nigerian drinks blog',
    'buy wine online Nigeria', 'beer styles guide', 'lagos cocktail recipes',
  ],
  robots: { index: true, follow: true },
  alternates: {
    canonical: `${BASE_URL}/blog`,
    languages: { 'en-NG': `${BASE_URL}/blog` },
  },
  openGraph: {
    type: 'website',
    url: `${BASE_URL}/blog`,
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    images: [{
      url: 'https://images.unsplash.com/photo-1559305616-3f99cd43e353?w=1200&q=80',
      width: 1200,
      height: 630,
      alt: 'DrinksHarbour Blog — drink guides, cocktail recipes, tasting notes',
    }],
    locale: 'en_NG',
  },
  twitter: {
    card: 'summary_large_image',
    site: '@DrinkHarbour',
    title: TITLE,
    description: DESCRIPTION,
    images: ['https://images.unsplash.com/photo-1559305616-3f99cd43e353?w=1200&q=80'],
  },
};

const breadcrumbJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE_URL}/blog` },
  ],
};

export default async function BlogPage() {
  const posts = await getPosts();

  const blogJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'DrinksHarbour Blog',
    description: DESCRIPTION,
    url: `${BASE_URL}/blog`,
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: BASE_URL,
      logo: { '@type': 'ImageObject', url: `${BASE_URL}/logo.png` },
    },
    inLanguage: 'en-NG',
    blogPost: posts.map(p => ({
      '@type': 'BlogPosting',
      headline: p.title,
      url: `${BASE_URL}/blog/${p.slug}`,
      datePublished: p.isoDate,
      author: { '@type': 'Person', name: p.author.name },
    })),
  };

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: posts.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${BASE_URL}/blog/${p.slug}`,
    })),
    numberOfItems: posts.length,
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(blogJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(itemListJsonLd) }} />
      <SeoContextBlock
        heading="Drinks guides, recipes and tasting notes"
        paragraphs={[
          'Read DrinksHarbour guides about wine, whisky, spirits, beer, cocktails and non-alcoholic drinks in Nigeria.',
          'Use the articles to compare styles, understand tasting notes and choose what to buy online for your home bar or next occasion.',
        ]}
        links={[
          { href: '/shop', label: 'Buy drinks online' },
          { href: '/categories', label: 'Browse drinks categories' },
          { href: '/brands', label: 'Explore drinks brands' },
        ]}
      />
      <Suspense>
        <BlogIndexClient posts={posts} />
      </Suspense>
    </>
  );
}
