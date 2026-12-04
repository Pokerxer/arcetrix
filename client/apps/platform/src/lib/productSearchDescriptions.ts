type ProductDescriptionFields = {
  name: string;
  metaDescription?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  vintage?: number | string | null;
  age?: number | null;
};

function cleanCopy(value?: string | null): string {
  return (value ?? '').replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ').trim();
}

const endsWithSnippetWord = new RegExp('[\\p{L}\\d)]$', 'u');

function completeSnippet(copy: string): string {
  if (!copy) return '';
  if (copy.length <= 160 && !/(?:\.{2,}|…)$/.test(copy)) {
    if (/[.!?]$/.test(copy)) return copy;
    if (copy.length < 160 && endsWithSnippetWord.test(copy)) return `${copy}.`;
  }
  const endings = Array.from(copy.slice(0, 160).matchAll(/[.!?](?=\s)/g));
  const ending = endings.at(-1)?.index ?? -1;
  return ending >= 65 ? copy.slice(0, ending + 1) : '';
}

export function buildMarketplaceProductDescription(product: ProductDescriptionFields): string {
  const storedMeta = cleanCopy(product.metaDescription);
  const authored = storedMeta.length >= 65 ? completeSnippet(storedMeta) : '';
  if (authored) return authored;

  for (const field of [product.shortDescription, product.description]) {
    const source = cleanCopy(field);
    if (source.length >= 65) {
      const snippet = completeSnippet(source);
      if (snippet) return snippet;
    }
  }

  const name = cleanCopy(product.name) || 'this product';
  const vintage = String(product.vintage ?? '');
  const age = product.age;
  const details = [
    /^\d{4}$/.test(vintage) && !name.includes(vintage) ? `${vintage} vintage` : '',
    typeof age === 'number' && Number.isInteger(age) && age > 0 && !name.match(/\d+/g)?.includes(String(age)) ? `${age} years old` : '',
  ].filter(Boolean).join(', ');
  const label = details ? `${name} (${details})` : name;
  const offer = ' Compare available sizes, seller prices and delivery options.';
  const lead = `Shop ${label} in Nigeria.`;
  if ((lead + offer).length <= 160) return lead + offer;
  if (lead.length <= 160) return lead;
  const maxName = 160 - 'Shop  in Nigeria.'.length;
  const boundary = name.lastIndexOf(' ', maxName);
  const shortName = name.slice(0, boundary > 0 ? boundary : maxName).replace(/[\s,;:–—-]+$/, '');
  return `Shop ${shortName} in Nigeria.`;
}

// Search Console product impressions, 22 October–18 November 2026.
// These entries match public catalogue slugs and avoid fixed prices or stock claims.
export const productSearchDescriptions: Readonly<Record<string, string>> = {
  'orijin-spirit-mixed-drink': 'Compare Orijin Spirit Mixed Drink prices and pack sizes in Nigeria. Check the labelled strength, seller availability and delivery options.',
  'old-smuggler-blended-scotch-whisky': 'Shop Old Smuggler Blended Scotch Whisky in Nigeria. Compare bottle sizes and seller prices for the same blend before ordering.',
  'four-cousins-sweet-red': 'Shop Four Cousins Sweet Red Wine in Nigeria. Compare single bottles and case offers by size, quantity and seller price.',
  'trophy-premium-lager-beer': 'Compare Trophy Premium Lager Beer prices in Nigeria. Check the container size and number of units before choosing a pack or case.',
  'label-5-classic-black-whisky': 'Shop Label 5 Classic Black Whisky in Nigeria. Confirm the Classic Black label, then compare available bottle sizes and seller prices.',
  'laphroaig-10-years-old-original-cask-strength-finish': 'Find Laphroaig 10 Year Old Cask Strength in Nigeria. Check the release and labelled strength before comparing seller offers.',
  'old-pulteney-12-years': 'Shop Old Pulteney 12 Year Old whisky in Nigeria. Compare the 12-year expression by bottle size, seller price and delivery options.',
  'poliphonia-family-blend-vinho-tinto': 'Find Poliphonia Family Blend Vinho Tinto in Nigeria. Check the offered vintage and compare bottles, prices and availability.',
  'glenfiddich-18-years-old': 'Compare Glenfiddich 18 Year Old whisky prices in Nigeria. Check the bottle size and any gift packaging included with the seller’s offer.',
  'life-continental-lager-beer': 'Shop Life Continental Lager Beer in Nigeria. Compare like-sized packs using the number of bottles or cans and the seller’s total price.',
  'smirnoff-ice-original': 'Find Smirnoff Ice Original in Nigeria. Check the Original label and compare container sizes, pack quantities and seller prices.',
  'james-king-blended-scotch-whisky-special-reserve': 'Shop James King Special Reserve Blended Scotch Whisky in Nigeria. Match the Special Reserve label when comparing sizes and prices.',
  'maltina-classic-non-alcoholic-malt-drink': 'Shop Maltina Classic Non-Alcoholic Malt Drink in Nigeria. Compare container sizes and the number of units in each pack before ordering.',
  'chivita-red-grape-juice': 'Compare Chivita Red Grape Juice in Nigeria by carton size, pack quantity and price per litre. Check available seller offers before ordering.',
  'hennessy-xo-la-carafe-high-energy': 'Find Hennessy X.O La Carafe High Energy in Nigeria. Confirm the presentation and bottle format before comparing collector or gift offers.',
  'castillo-grande-tempranillo-red-wine': 'Shop Castillo Grande Tempranillo Red Wine in Nigeria. Check the red-wine label, bottle size and offered vintage when comparing sellers.',
  'chivita-active-carrot-orange-fruit-nectar': 'Shop Chivita Active Carrot Orange Fruit Nectar in Nigeria. Compare carton volumes and pack quantities for the same flavour.',
  'budweiser-premium-lager-beer': 'Compare Budweiser Premium Lager Beer prices in Nigeria. Match the container volume and pack count when comparing case and single-unit offers.',
  'black-white-blended-scotch-whisky': 'Shop Black & White Blended Scotch Whisky in Nigeria. Compare bottle sizes and seller offers for the same blend.',
  '1979-raices-argentinas-cabernet-sauvignon': 'Find 1979 Raíces Argentinas Cabernet Sauvignon in Nigeria. Compare current prices and bottle sizes for this Cabernet Sauvignon listing.',
  '1979-raices-argentinas-sweet-red-blend': 'Shop 1979 Raíces Argentinas Sweet Red Blend in Nigeria. Confirm the Sweet Red Blend label and compare bottle or case offers.',
};
