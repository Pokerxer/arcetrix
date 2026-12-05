'use strict';

const { preprocessQuery, toSearchPattern, catalogueNamePattern, normalizeText, catalogueTokens } = require('./semanticSearch.service');

// The catalogue tokenization and the bounded fuzzy name pattern live in
// semanticSearch.service.js (single definition — buildExpandedTextQuery reuses
// the same pattern for the storefront retrieval clause). Re-exported here so
// existing consumers keep their import paths.
const normalize = normalizeText;
const tokens = catalogueTokens;

// Damerau-Levenshtein also recognizes adjacent transpositions, e.g. "walkre".
function distance(left, right) {
  const a = left.slice(0, 48), b = right.slice(0, 48);
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

function wordScore(query, word) {
  if (query === word) return 1;
  if (word.startsWith(query)) return 0.95;
  if (query.length < 4 || /^\d+$/.test(query)) return 0;
  const edits = distance(query, word);
  // 2 edits reach the 6-letter misspellings shoppers actually type
  // ("perion" → "perignon", "johnny" → "johnnie"); the 30% ratio cap keeps
  // the looseness bounded (pinned in __tests__/searchRobustness.test.js).
  return edits <= (query.length >= 6 ? 2 : 1) && edits / Math.max(query.length, word.length) <= 0.3
    ? 1 - edits / Math.max(query.length, word.length) : 0;
}

function coverage(queryWords, field) {
  const words = tokens(field);
  return queryWords.map((query) => Math.max(0, ...words.map((word) => wordScore(query, word))));
}

function rankCatalogueProducts(products, rawQuery) {
  const query = normalize(rawQuery).slice(0, 160);
  const queryWords = tokens(query);
  if (!queryWords.length) return [];
  const expanded = preprocessQuery(query).expandedTerms.map(normalize);

  return products.map((product) => {
    const name = normalize(product.name);
    const nameMatches = coverage(queryWords, name);
    const count = nameMatches.filter(Boolean).length;
    const metadata = [product.type, product.subType, product.brand?.name, product.category?.name,
      product.subCategory?.name, product.originCountry, product.producer,
      ...(product.flavorProfile || []), product.shortDescription].map(normalize).join(' ');
    let score = 0, matchKind = 'related', matchReason = 'Related product';
    if (product.barcode && normalize(product.barcode) === query) {
      score = 10000; matchKind = 'exact'; matchReason = 'Exact barcode';
    } else if (name === query) {
      score = 9000; matchKind = 'exact'; matchReason = 'Exact name';
    } else if (name.startsWith(query)) {
      score = name[query.length] === ' ' ? 8000 : 6500;
      matchKind = 'close'; matchReason = 'Name starts with your search';
    } else if (name.includes(query)) {
      score = 7000; matchKind = 'close'; matchReason = 'Matching name';
    } else if (count === queryWords.length) {
      score = 6000 + nameMatches.reduce((sum, value) => sum + value, 0) * 100;
      matchKind = 'close'; matchReason = nameMatches.every((value) => value === 1)
        ? 'Matching name words' : 'Similar name';
    } else if (count) {
      score = 3000 + (count / queryWords.length) * 1000;
      matchReason = 'Partially matching name';
    } else if (expanded.some((term) => term.length >= 2 && (
      normalize(metadata).includes(term) || coverage(tokens(term), name).every(Boolean)
    ))) {
      score = 2000; matchReason = 'Related brand, type or description';
    }
    return { ...product, matchKind, matchReason, matchScore: score };
  }).filter((product) => product.matchScore > 0)
    .sort((a, b) => b.matchScore - a.matchScore || normalize(a.name).length - normalize(b.name).length || a.name.localeCompare(b.name)
      || String(a._id).localeCompare(String(b._id)));
}

// catalogueNamePattern is defined in semanticSearch.service.js and imported at
// the top of this file (single definition, shared with the storefront text
// query). Re-exported unchanged below for the existing consumers
// (catalogue-search.service.js, __tests__/catalogueSmartSearch.test.js).

module.exports = { rankCatalogueProducts, catalogueNamePattern, normalize };
