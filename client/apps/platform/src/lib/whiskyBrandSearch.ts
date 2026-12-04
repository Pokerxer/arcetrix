type WhiskyBrandGuide = {
  title: string;
  description: string;
  advice: string;
  bottles: { slug: string; name: string }[];
  comparison?: { href: string; label: string };
};

const guides: Record<string, WhiskyBrandGuide> = {
  glenfiddich: {
    title: 'Glenfiddich Whisky Prices in Nigeria',
    description: 'Compare Glenfiddich whisky prices in Nigeria for the 12, 15, 16, 18 and 21 Year Old releases. Check each seller’s bottle size, stock and delivery options.',
    advice: 'Start with the age and the edition on the label. The Aston Martin F1 release is a specific Glenfiddich 16 edition. For an 18 or 21 Year Old gift, check whether the seller includes the presentation box and compare the same bottle size.',
    bottles: [
      { slug: 'glenfiddich-12-years-old', name: 'Glenfiddich 12 Year Old' },
      { slug: 'glenfiddich-15-years-old', name: 'Glenfiddich 15 Year Old' },
      { slug: 'glenfiddich-16-aston-martin-f1-limited-edition', name: 'Glenfiddich 16 Aston Martin F1' },
      { slug: 'glenfiddich-18-years-old', name: 'Glenfiddich 18 Year Old' },
      { slug: 'glenfiddich-21-years-old', name: 'Glenfiddich 21 Year Old' },
    ],
  },
  'the-macallan': {
    title: 'Macallan Whisky Prices in Nigeria',
    description: 'Compare Macallan whisky prices in Nigeria, including 12, 15 and 18 Year Old Double Cask and 18 Year Old Sherry Oak. Check current seller offers and bottle sizes.',
    advice: 'Compare the range as well as the age. Double Cask and Sherry Oak are different Macallan releases, including where both carry the same age statement. Check the exact label and bottle size before you compare prices.',
    bottles: [
      { slug: 'the-macallan-12-years-double-cask', name: 'Macallan 12 Double Cask' },
      { slug: 'the-macallan-15-years-old-double-cask-collection', name: 'Macallan 15 Double Cask' },
      { slug: 'the-macallan-18-years-old-double-cask-collection', name: 'Macallan 18 Double Cask' },
      { slug: 'the-macallan-18-years-old-sherry-oak-collection', name: 'Macallan 18 Sherry Oak' },
    ],
    comparison: {
      href: '/blog/macallan-12-vs-15-vs-18-years-is-the-price-worth-it',
      label: 'Read the Macallan 12 vs 15 vs 18 comparison',
    },
  },
  glenlivet: {
    title: 'The Glenlivet Whisky Prices in Nigeria',
    description: 'Compare The Glenlivet whisky prices in Nigeria. Find French Oak Reserve and 18 Year Old Batch Reserve, and verify bottle sizes and current seller offers.',
    advice: 'Look for French Oak Reserve or Batch Reserve on the seller’s bottle label. Match the edition and bottle size when comparing the 15 and 18 Year Old listings, and check if the offer includes gift packaging.',
    bottles: [
      { slug: 'the-glenlivet-15-years-old-french-oak-reserve-single-malt-scotch-whisky', name: 'The Glenlivet 15 French Oak Reserve' },
      { slug: 'the-glenlivet-18-years-batch-reserve', name: 'The Glenlivet 18 Batch Reserve' },
    ],
  },
};

export function getWhiskyBrandGuide(slug: string): WhiskyBrandGuide | undefined {
  return Object.hasOwn(guides, slug) ? guides[slug] : undefined;
}
