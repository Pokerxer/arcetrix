import { productSearchDescriptions } from "./productSearchDescriptions";
import { catalogueSearchSnippets } from "./catalogueSearchSnippets";

const marketplaceSearchSnippets: Record<string, { metaTitle: string; metaDescription: string }> = {
  ...catalogueSearchSnippets,
  'glenfiddich-12-years-old': {
    metaTitle: 'Glenfiddich 12 Year Old Price in Nigeria',
    metaDescription: 'Compare Glenfiddich 12 Year Old single malt Scotch whisky prices in Nigeria. Check the bottle size, exact edition and current seller availability.',
  },
  'glenfiddich-15-years-old': {
    metaTitle: 'Glenfiddich 15 Year Old Price in Nigeria',
    metaDescription: 'Compare Glenfiddich 15 Year Old whisky prices in Nigeria. Check the label and bottle size, and confirm whether the seller includes a gift box.',
  },
  'glenfiddich-16-aston-martin-f1-limited-edition': {
    metaTitle: 'Glenfiddich 16 Aston Martin F1 Price Nigeria',
    metaDescription: 'See the Glenfiddich 16 Year Old Aston Martin Formula One limited edition. Compare current offers in Nigeria and confirm bottle size and presentation.',
  },
  'glenfiddich-18-years-old': {
    metaTitle: 'Glenfiddich 18 Year Old Price in Nigeria',
    metaDescription: productSearchDescriptions['glenfiddich-18-years-old'],
  },
  'glenfiddich-21-years-old': {
    metaTitle: 'Glenfiddich 21 Year Old Price in Nigeria',
    metaDescription: 'Compare current Glenfiddich 21 Year Old whisky prices in Nigeria. Check the exact edition, bottle size, seller availability and gift presentation.',
  },
  'the-macallan-12-years-double-cask': {
    metaTitle: 'Macallan 12 Double Cask Price in Nigeria',
    metaDescription: 'Compare Macallan 12 Year Old Double Cask prices in Nigeria. Check the Double Cask label, available sizes and the seller’s current stock before ordering.',
  },
  'the-macallan-18-years-old-double-cask-collection': {
    metaTitle: 'Macallan 18 Double Cask Price in Nigeria',
    metaDescription: 'Compare Macallan 18 Year Old Double Cask whisky prices in Nigeria. Verify the Double Cask edition, bottle size and seller availability.',
  },
  'the-macallan-18-years-old-sherry-oak-collection': {
    metaTitle: 'Macallan 18 Sherry Oak Price in Nigeria',
    metaDescription: 'Compare Macallan 18 Year Old Sherry Oak whisky prices in Nigeria. Check the Sherry Oak label, listed release and current bottle sizes before buying.',
  },
  'the-glenlivet-15-years-old-french-oak-reserve-single-malt-scotch-whisky': {
    metaTitle: 'Glenlivet 15 French Oak Price in Nigeria',
    metaDescription: 'Compare The Glenlivet 15 Year Old French Oak Reserve prices in Nigeria. Check the French Oak Reserve label, available sizes and seller offers.',
  },
  'the-glenlivet-18-years-batch-reserve': {
    metaTitle: 'Glenlivet 18 Batch Reserve Price in Nigeria',
    metaDescription: 'Compare The Glenlivet 18 Year Old Batch Reserve prices in Nigeria. Check the edition, bottle size and current seller offers before ordering.',
  },
  // Nigeria Web Search Console queries, 19 Aug–19 Nov 2026. All selected pages were indexed.
  'salamanca-tequila-blanco': {
    metaTitle: 'Salamanca Tequila Blanco Price in Nigeria',
    metaDescription: 'Compare Salamanca Tequila Blanco offers in Nigeria. Check for Blanco on the label and compare the price for the same bottle size before ordering.',
  },
  'chivita-apple-juice': {
    metaTitle: 'Chivita Apple Juice Price in Nigeria',
    metaDescription: 'Compare Chivita Apple Juice prices in Nigeria. Check the apple flavour, volume per pack and number of packs per carton to compare the total price.',
  },
  'royal-salute-21-years': {
    metaTitle: 'Royal Salute 21 Year Old Price in Nigeria',
    metaDescription: 'Compare Royal Salute 21 Year Old whisky prices in Nigeria. Check the expression and bottle volume, and confirm what the seller includes for gifting.',
  },
  'santa-rita-tres-medallas-sauvignon-blanc': {
    metaTitle: 'Santa Rita 3 Medallas Sauvignon Blanc',
    metaDescription: 'Find Santa Rita 3 Medallas Sauvignon Blanc in Nigeria. Confirm the Sauvignon Blanc label, bottle size and listed vintage when comparing offers.',
  },
  'lagavulin-16-year-old-43': {
    metaTitle: 'Lagavulin 16 Year Old Price in Nigeria',
    metaDescription: 'Compare Lagavulin 16 Year Old single malt Scotch prices in Nigeria. Match the 16-year label, 43% ABV and the bottle size listed by each seller.',
  },
  'amabile-di-rosa-sweet-rose': {
    metaTitle: 'Amabile di Rosa Sweet Rosé Wine in Nigeria',
    metaDescription: 'Find Amabile di Rosa Sweet Rosé Wine in Nigeria. Look for the sweet rosé label and check bottle volume and pack quantity before comparing prices.',
  },
  'bold-98-irish-whiskey': {
    metaTitle: 'Bold 98 Irish Whiskey Price in Nigeria',
    metaDescription: 'Shop Bold 98 Irish Whiskey in Nigeria. Check the Bold 98 label and the volume listed by the seller to compare like-for-like bottle prices.',
  },
  '13-secrets-tempranillo-rioja': {
    metaTitle: '13 Secrets Rioja Tempranillo in Nigeria',
    metaDescription: 'Find 13 Secrets Tempranillo Rioja in Nigeria. Check the Rioja and Tempranillo on the label, then compare the listed vintage, volume and seller price.',
  },
  'carillonade-bordeaux-red-wine': {
    metaTitle: 'Carillonade Bordeaux Red Wine in Nigeria',
    metaDescription: 'Compare Carillonade Bordeaux Red Wine prices in Nigeria. Confirm the Bordeaux label and listed vintage before comparing it with other Carillonade reds.',
  },
  'cazcabel-tequila-reposado': {
    metaTitle: 'Cazcabel Reposado Tequila Price in Nigeria',
    metaDescription: 'Find Cazcabel Reposado Tequila in Nigeria. Check the Reposado label and bottle size when comparing prices with other Cazcabel editions.',
  },
  'glen-silvers-blended-scotch-whisky': {
    metaTitle: 'Glen Silvers Scotch Whisky Price in Nigeria',
    metaDescription: 'Compare Glen Silvers Blended Scotch Whisky prices in Nigeria. Match the blend and bottle volume, and check which package the seller lists.',
  },
  'swartland-serengeti-sweet-white': {
    metaTitle: 'Serengeti Sweet White Wine Price in Nigeria',
    metaDescription: 'Compare Swartland Serengeti Sweet White Wine prices in Nigeria. Check for Sweet White on the label and compare the seller’s bottle and case options.',
  },
  'angel-non-alcoholic-sparkling-red-grape-wine': {
    metaTitle: 'Angel Sparkling Red Grape (Non-Alcoholic)',
    metaDescription: 'Find Angel Non-Alcoholic Sparkling Red Grape Wine in Nigeria. Confirm the non-alcoholic red grape label, then compare bottle and pack prices.',
  },
  'frontera-cabernet-sauvignon-red-wine': {
    metaTitle: 'Frontera Cabernet Sauvignon in Nigeria',
    metaDescription: 'Compare Frontera Cabernet Sauvignon red wine prices in Nigeria. Match the Cabernet Sauvignon label, listed vintage and bottle volume on each offer.',
  },
  'hennessy-paradis': {
    metaTitle: 'Hennessy Paradis Cognac Price in Nigeria',
    metaDescription: 'Compare Hennessy Paradis Cognac prices in Nigeria. Check that quotes cover the same bottle volume, presentation and included packaging.',
  },
  'chivita-pineapple-juice': {
    metaTitle: 'Chivita Pineapple Juice Price in Nigeria',
    metaDescription: 'Shop Chivita Pineapple Juice in Nigeria. Compare the litre size and number of packs in each offer to see what a carton actually costs.',
  },
  'sandeman-fine-ruby-porto': {
    metaTitle: 'Sandeman Fine Ruby Port Wine in Nigeria',
    metaDescription: 'Find Sandeman Fine Ruby Porto in Nigeria. Check for Fine Ruby on the label when comparing Port styles, then match the bottle size and seller price.',
  },
  'teeling-whiskey-18-years': {
    metaTitle: 'Teeling 18 Year Old Whiskey Price in Nigeria',
    metaDescription: 'Compare Teeling 18 Year Old Irish whiskey prices in Nigeria. Confirm the release and cask details on the offered bottle before comparing prices.',
  },
  'don-julio-a-ejo-1942': {
    metaTitle: 'Don Julio 1942 Añejo Price in Nigeria',
    metaDescription: 'Compare Don Julio 1942 Añejo Tequila prices in Nigeria. Check for 1942 on the bottle and carton, and confirm the offered volume and packaging.',
  },
  'martell-vs': {
    metaTitle: 'Martell VS Cognac Price in Nigeria',
    metaDescription: 'Compare Martell V.S Cognac prices in Nigeria. Check the V.S designation and bottle size to compare offers for the same release.',
  },
};

// Search snippets describe the catalogue identity. Seller data and rich descriptions stay authoritative.
export function withMarketplaceProductCopy<T extends {
  metaTitle?: string;
  metaDescription?: string;
  shortDescription?: string;
}>(product: T, slug: string): T {
  if (slug === 'the-macallan-15-years-old-double-cask-collection') {
    const correctCaskCopy = (copy?: string) => copy?.replace(
      /(?:blends?|combines?) (?:ex[- ]?)?bourbon and sherry casks/gi,
      'uses sherry-seasoned American and European oak casks',
    );
    return {
      ...product,
      metaTitle: 'Macallan 15 Double Cask Price in Nigeria',
      metaDescription: 'Shop The Macallan Double Cask 15 Year Old Scotch whisky, matured in sherry-seasoned American and European oak. Compare available bottle sizes in Nigeria.',
      shortDescription: correctCaskCopy(product.shortDescription),
    };
  }
  if (slug === 'asconi-agor-sweet-red-wine') {
    return {
      ...product,
      metaDescription: 'Compare current Asconi Agor Sweet Red Wine prices and bottle sizes in Nigeria. Check seller availability, pack quantities and delivery before ordering.',
    };
  }
  if (Object.hasOwn(marketplaceSearchSnippets, slug)) {
    return { ...product, ...marketplaceSearchSnippets[slug] };
  }
  const description = Object.hasOwn(productSearchDescriptions, slug) ? productSearchDescriptions[slug] : undefined;
  return description ? { ...product, metaDescription: description } : product;
}
