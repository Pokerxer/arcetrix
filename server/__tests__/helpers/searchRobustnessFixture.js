'use strict';
//
// Storefront search robustness fixture (audit item 5 follow-up, 2026-12-05).
//
// A dependency-free simulation of the retrieval predicate the public search
// endpoint (GET /api/products/search → product.service#searchProducts) applies:
//
//   1. semanticSearch.buildExpandedTextQuery(query)  → text $or clause
//   2. product.service#buildTaxonomyQueryClauses     → brand/category ids for
//      the raw query — simulated here as "the query regex matches the brand
//      name", which is what the Brand.find({ name: re }) resolves to.
//
// Mongo semantics for the clause evaluation are the same minimal matcher the
// textQuery test uses: RegExp on strings and arrays, literal otherwise.
//
// Catalog fixture provenance: names taken from the real seed data
// (scripts/seed.js, scripts/seed-brands.js, scripts/seed-sale-products.js,
// data/catalog-taxonomy-products.js). Names marked AUDIT-ONLY are not in the
// real catalog — the audit's robustness list includes them, so they are kept
// as engine fixtures to pin the query forms (run-together words, truncation);
// the report must note that the real catalog holds none of them.

const {
  buildExpandedTextQuery,
  toSearchPattern,
} = require('../../services/semanticSearch.service');
const { rankCatalogueProducts, catalogueNamePattern } = require('../../services/catalogue-search-ranking');

const CATALOG = [
  { name: 'Jameson Irish Whiskey', brand: { name: 'Jameson' }, type: 'whiskey', shortDescription: 'Triple distilled Irish whiskey, smooth and balanced.' },
  { name: 'Johnnie Walker Black Label', brand: { name: 'Johnnie Walker' }, type: 'whiskey', shortDescription: 'Blended scotch whisky with smoky depth.' },
  { name: 'Hennessy VSOP', brand: { name: 'Hennessy' }, type: 'cognac', shortDescription: 'Fine champagne cognac.' },
  { name: 'Dom Pérignon Vintage Champagne', brand: { name: 'Dom Pérignon' }, type: 'champagne', shortDescription: 'Prestige cuvée champagne from France.' },
  { name: 'Moët & Chandon Impérial Brut', brand: { name: 'Moët & Chandon' }, type: 'champagne', shortDescription: 'Iconic french champagne.' },
  { name: 'Chivas Regal 12 Year Old', brand: { name: 'Chivas Regal' }, type: 'whiskey', shortDescription: 'Blended scotch whisky.' },
  { name: 'Star Lager Beer', brand: { name: 'Star' }, type: 'beer', shortDescription: "Nigeria's favourite lager beer." },
  { name: 'Maltina', brand: { name: 'Maltina' }, type: 'malt_drink', shortDescription: 'Non-alcoholic malt drink.' },
  { name: 'Malta Guinness', brand: { name: 'Malta Guinness' }, type: 'malt_drink', shortDescription: 'Malt drink with vitamins.' },
  { name: 'Amstel Malt', brand: { name: 'Amstel' }, type: 'malt_drink', shortDescription: 'Non-alcoholic malt beverage.' },
  { name: 'Smirnoff Ice Original', brand: { name: 'Smirnoff' }, type: 'premixed_cocktail', shortDescription: 'Vodka-based ready to drink cooler.' },
  { name: 'Monin Caramel Syrup', brand: { name: 'Monin' }, type: 'flavoured_syrup', shortDescription: 'Coffee syrup.' },
  // AUDIT-ONLY engine fixtures (not in the real catalog):
  { name: 'Voss Still Water', brand: { name: 'Voss' }, type: 'water', shortDescription: 'Premium still water.' },
  { name: 'Sea Moss Ginger Drink', brand: { name: "Nature's Way" }, type: 'fruit_juice', shortDescription: 'Chilled wellness drink.' },
  { name: 'Chivita Orange Juice', brand: { name: 'Chivita' }, type: 'fruit_juice', shortDescription: 'Chilled fruit juice.' },
  { name: 'Fayrouz Pear Malt', brand: { name: 'Fayrouz' }, type: 'soft_drink', shortDescription: 'Sparkling soft drink.' },
];

/** Evaluate a single `{ path: RegExp|literal }` clause against a plain document. */
function clauseMatches(clause, doc) {
  const [path, matcher] = Object.entries(clause)[0];
  const value = path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), doc);
  if (value === undefined || value === null) return false;
  if (matcher instanceof RegExp) {
    return Array.isArray(value)
      ? value.some((v) => matcher.test(String(v)))
      : matcher.test(String(value));
  }
  return value === matcher;
}

function docMatches(clause, doc) {
  if (clause.$or) return clause.$or.some((c) => docMatches(c, doc));
  if (clause.$and) return clause.$and.every((c) => docMatches(c, doc));
  return clauseMatches(clause, doc);
}

/** Simulation of buildTaxonomyQueryClauses: the raw query resolves brand ids. */
function taxonomyBrandsFor(query) {
  const re = new RegExp(toSearchPattern(query.trim()), 'i');
  return new Set(CATALOG.filter((p) => re.test(p.brand.name)).map((p) => p.brand.name));
}

/**
 * Names the public storefront search would return for `query` — the two
 * retrieval clauses of product.service#searchProducts over the fixture catalog.
 */
function storefrontMatches(query) {
  const clause = buildExpandedTextQuery(query);
  if (!clause) return [];
  const brands = taxonomyBrandsFor(query);
  const hits = CATALOG.filter((p) => docMatches(clause, p));
  const seen = new Set(hits.map((p) => p.name));
  return hits.concat(
    CATALOG.filter((p) => brands.has(p.brand.name) && !seen.has(p.name)),
  ).map((p) => p.name);
}

/** Top ranked names from the staff catalogue-search ranking engine. */
function rankedMatches(query, limit = 4) {
  return rankCatalogueProducts(CATALOG, query).slice(0, limit)
    .map((p) => ({ name: p.name, matchKind: p.matchKind, matchReason: p.matchReason }));
}

/** The fuzzy name pattern the text query adds for the NAME field. */
function resilientNamePattern(query) {
  return catalogueNamePattern(query);
}

module.exports = {
  CATALOG,
  clauseMatches,
  docMatches,
  storefrontMatches,
  rankedMatches,
  resilientNamePattern,
};
