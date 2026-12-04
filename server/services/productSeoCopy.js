const { isBeverageType } = require('../constants/productTypes');

const PRODUCT_SEO_GUIDANCE = {
  metaTitle: 'Lead with the searchable product name, exact expression and drink style. For beverages, use a natural purchase phrase (for example, “Buy SKYY Infusions Citrus Flavoured Vodka”) when it fits without losing the variant. Stay within 45 characters for the title before the storefront appends “ | DrinksHarbour”. Keep age, vintage and edition identifiers needed to tell similar products apart.',
  seoH1: 'Write a natural product-page heading (up to 70 characters). Keep the exact expression and include the drink style once. Skip prices, calls to buy, location filler and ABV unless the strength identifies the expression.',
  metaDescription: 'Write one or two complete sentences, up to 160 characters. Put the exact expression and strongest documented buying detail early, such as the flavour, style, occasion or a practical way to serve it. Work in a natural DrinksHarbour shopping cue where it fits. Use “Nigeria” only when it reads naturally for the beverage marketplace. Beverage example: “Shop SKYY Infusions Citrus Flavoured Vodka on DrinksHarbour. Serve this citrus vodka with soda and lime or use it in a Cosmopolitan.” Adapt the wording to the product. Frame suggested serves as ideas. Avoid a spec list, boilerplate, repeated search terms and claims about price, stock or delivery. Mention ABV or size only when documented and useful to the decision. Use a shorter complete snippet if the facts are limited.',
  keywords: 'Suggest distinct search phrases for this exact product, its brand, expression and documented style. For beverages include relevant Nigerian purchase-intent terms when natural. Exclude existing terms, near duplicates and generic filler.',
};

function productSeoInstructions(fields = Object.keys(PRODUCT_SEO_GUIDANCE)) {
  return [
    'Use supplied or confirmed product facts, British English and wording specific to this exact page. Treat other variants and producer pack sizes as reference only. For non-beverage tenant products omit DrinksHarbour and Nigerian marketplace claims.',
    ...fields.map(field => `- ${field}: ${PRODUCT_SEO_GUIDANCE[field]}`),
  ].join('\n');
}

const plainLine = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const sameText = (first, second) => first.toLowerCase() === second.toLowerCase();

function productSearchTitle(title, name, type) {
  const clean = plainLine(title).replace(/\s*[|·•/,:–—-]\s*DrinksHarbour$/i, '');
  if (!clean) return '';
  const exactName = plainLine(name);
  const base = clean.length <= 45 ? clean : exactName;
  if (isBeverageType(type) && sameText(base, exactName) && !/^buy\b/i.test(base) && base.length <= 41) {
    return `Buy ${base}`;
  }
  return base.length <= 45 ? base : '';
}

function productSearchHeading(heading, name) {
  const exactName = plainLine(name);
  const clean = plainLine(heading);
  if (!clean) return '';
  const headingWithoutStrength = /%|\b(?:ABV|proof|cask strength)\b/i.test(exactName) ? clean
    : clean.replace(/(?:\s*[,–—-]\s*|\s+\(?)\d+(?:\.\d+)?\s*%\s*ABV\)?$/i, '');
  if (headingWithoutStrength && headingWithoutStrength.length <= 70) return headingWithoutStrength;
  return exactName.length <= 70 ? exactName : '';
}

const sentenceSegmenter = new Intl.Segmenter('en-GB', { granularity: 'sentence' });

function productSearchSnippet(value) {
  const snippet = plainLine(value);
  if (snippet.length <= 160) return snippet;

  let copy = '';
  for (const { segment, index } of sentenceSegmenter.segment(snippet)) {
    const end = index + segment.trimEnd().length;
    if (end > 160) break;
    copy = snippet.slice(0, end);
  }
  return copy;
}

module.exports = {
  PRODUCT_SEO_GUIDANCE,
  productSeoInstructions,
  productSearchTitle,
  productSearchHeading,
  productSearchSnippet,
};
