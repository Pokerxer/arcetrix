import { Metadata } from 'next';
import logoImg from '@public/arcetrix-wordmark.png';
import { LAYOUT_OPTIONS } from '@/config/enums';
import logoIconImg from '@public/arcetrix-mark-white.png';
import { OpenGraph } from 'next/dist/lib/metadata/types/opengraph-types';

enum MODE {
  DARK = 'dark',
  LIGHT = 'light',
}

export const siteConfig = {
  title: 'Arcetrix Core',
  description: 'Arcetrix Core business management dashboard',
  logo: logoImg,
  icon: logoIconImg,
  mode: MODE.LIGHT,
  layout: LAYOUT_OPTIONS.HYDROGEN,
};

export const metaObject = (
  title?: string,
  openGraph?: OpenGraph,
  description: string = siteConfig.description
): Metadata => {
  const pageTitle = title ? `${title} - ${siteConfig.title}` : siteConfig.title;
  return {
    title: pageTitle,
    description,
    openGraph: openGraph ?? {
      title: pageTitle,
      description,
      siteName: siteConfig.title,
      locale: 'en_US',
      type: 'website',
    },
  };
};
