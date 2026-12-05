// server/__tests__/searchRobustness.test.js
//
// Audit item 5 follow-up (2026-12-05): "Test spelling mistakes, partial names
// and common Nigerian product names." The storefront retrieval predicate
// (GET /api/products/search) is exercised against a real-catalog fixture —
// see helpers/searchRobustnessFixture.js for the pipeline simulation and the
// fixture provenance. The platform vitest suite
// (client/apps/platform/src/components/Modal/search-robustness.test.tsx) runs
// the SAME fixture through the SAME helper, plus row-render pins.

const test = require('node:test');
const assert = require('node:assert');
const {
  CATALOG,
  storefrontMatches,
  rankedMatches,
  resilientNamePattern,
} = require('./helpers/searchRobustnessFixture');
const { buildExpandedTextQuery } = require('../services/semanticSearch.service');

// ── The matrix: typo → expected product (storefront retrieval) ───────────────

test('one-edit brand typos surface the right product on the storefront', () => {
  assert.ok(storefrontMatches('jameon').includes('Jameson Irish Whiskey'), '"jameon" must surface Jameson (the resilient name pattern handles one-edit typos)');
  assert.ok(storefrontMatches('henseny').includes('Hennessy VSOP'), '"henseny" surfaces Hennessy via the brand-typo alias (3 edits — beyond bounded edit distance)');
  assert.ok(storefrontMatches('henessey').includes('Hennessy VSOP'), '"henessey" surfaces Hennessy via the brand-typo alias');
  assert.ok(storefrontMatches('johny walker').includes('Johnnie Walker Black Label'), '"johny walker" surfaces Johnnie Walker');
  assert.ok(storefrontMatches('don perion').includes('Dom Pérignon Vintage Champagne'), '"don perion" must surface Dom Pérignon');
});

test('a truncated brand name still finds the full name', () => {
  assert.ok(storefrontMatches('vos').includes('Voss Still Water'), '"vos" is a substring of Voss — plain alternation already matches');
});

test('partial names surface the brand family', () => {
  assert.ok(storefrontMatches('jam').includes('Jameson Irish Whiskey'), '"jam" must surface Jameson');
  assert.ok(storefrontMatches('hen').includes('Hennessy VSOP'), '"hen" must surface Hennessy');
});

test('Nigerian names and colloquialisms find their products', () => {
  assert.ok(storefrontMatches('maltina').includes('Maltina'), '"maltina" is in the real catalog');
  assert.ok(storefrontMatches('star beer').includes('Star Lager Beer'), '"star beer" must surface Star Lager Beer');
  assert.ok(storefrontMatches('smirnoff ice').includes('Smirnoff Ice Original'), '"smirnoff ice" is in the real catalog');
  // Run-together word: the catalogue name is spaced.
  assert.ok(storefrontMatches('seamoss').includes('Sea Moss Ginger Drink'), '"seamoss" must find the spaced "Sea Moss" name (space-optional split variants)');
  // AUDIT-ONLY fixtures — not in the real catalog; they pin the query forms.
  assert.ok(storefrontMatches('chivita').includes('Chivita Orange Juice'), '"chivita" (audit-only fixture) surfaces by substring');
  assert.ok(storefrontMatches('fayrouz').includes('Fayrouz Pear Malt'), '"fayrouz" (audit-only fixture) surfaces by substring');
});

test('"origin" does not crash and only matches names that contain it', () => {
  const hits = storefrontMatches('origin');
  for (const name of hits) {
    assert.ok(/origin/i.test(name), `"origin" returned a non-matching name: ${name}`);
  }
});

test('degenerate queries return nothing and never throw', () => {
  for (const q of ['', '   ', '!!!', '  ', '%20', "jameson'; drop", 'a.*b']) {
    assert.doesNotThrow(() => storefrontMatches(q), `query ${JSON.stringify(q)} must not throw`);
    if (q.trim() === '' || !q.trim().match(/[a-z0-9]/i)) {
      assert.deepEqual(storefrontMatches(q), [], `query ${JSON.stringify(q)} must match nothing`);
    }
  }
  assert.ok(storefrontMatches('  jameson  ').includes('Jameson Irish Whiskey'), 'whitespace-padded query still matches');
});

test('accents fold both directions on the typo-tolerant path too', () => {
  assert.ok(storefrontMatches('moet').includes('Moët & Chandon Impérial Brut'));
  assert.ok(storefrontMatches('don perion').includes('Dom Pérignon Vintage Champagne'), 'unaccented query reaches the accented "Pérignon"');
});

// ── Clause shape guards ───────────────────────────────────────────────────────

test('the resilient pattern is name-field only, anchored, and bounded', () => {
  const pattern = resilientNamePattern('henessey');
  assert.ok(pattern.source.includes("(?:^|[\\s&"), 'variants stay word-start anchored');
  assert.ok(!pattern.test('the hennessy motto'), 'no word-boundary escape hatch in the middle of unrelated prose');

  const fields = buildExpandedTextQuery('bordeaux').$or.map((c) => Object.keys(c)[0]);
  for (const field of ['originCountry', 'region', 'appellation', 'producer']) {
    assert.ok(fields.includes(field), `provenance field ${field} must stay searched`);
  }
});

test('the fuzzy name clause stays off for empty and punctuation-only queries', () => {
  const namePatterns = (q) => buildExpandedTextQuery(q).$or
    .filter((c) => 'name' in c && c.name instanceof RegExp)
    .map((c) => c.name.source);
  // '!!!' keeps only the literal text alternation — no edit/space variants.
  for (const source of namePatterns('!!!')) {
    assert.ok(!source.includes('[a-zà-ž]') && !source.includes('[\\s\\-]*'),
      `punctuation-only query must not add resilient name variants: ${source}`);
  }
  assert.equal(buildExpandedTextQuery(''), null);
  assert.equal(buildExpandedTextQuery('   '), null);
});

// ── Fuzzy ranking engine (staff catalogue search path) ───────────────────────

test('ranking surfaces the same typo targets (bounded Damerau-Levenshtein)', () => {
  const names = (q) => rankedMatches(q, 10).map((r) => r.name);
  assert.ok(names('jameon').includes('Jameson Irish Whiskey'));
  assert.ok(names('henseny').includes('Hennessy VSOP'), 'alias expansion reaches the ranking engine');
  assert.ok(names('henessey').includes('Hennessy VSOP'));
  assert.ok(names('don perion').includes('Dom Pérignon Vintage Champagne'), '6-letter tokens now allow 2 edits');
  assert.ok(names('maltina').includes('Maltina'));
});

test('ranking stays bounded: out-of-reach misspellings still score 0', () => {
  // "henseny" is 3 edits from "hennessy" (37.5% > the 30% cap) — retrieval
  // for it comes from the brand-typo alias, not from loosening the cap.
  const { rankCatalogueProducts } = require('../services/catalogue-search-ranking');
  const hit = rankCatalogueProducts([{ name: 'Absolutely Unrelated Gin' }], 'henseny');
  assert.deepEqual(hit, [], 'a 3-edit misspelling must not drag in unrelated products');
});

test('single definition: ranking re-exports the same pattern the text query uses', () => {
  const ranking = require('../services/catalogue-search-ranking');
  const semantic = require('../services/semanticSearch.service');
  assert.equal(ranking.catalogueNamePattern, semantic.catalogueNamePattern, 'catalogueNamePattern moved, import paths preserved');
  assert.equal(ranking.normalize, semantic.normalizeText, 'normalize moved, import paths preserved');
  assert.equal(ranking.catalogueNamePattern('henessy').source, resilientNamePattern('henessy').source);
});

// ── Fixture sanity ────────────────────────────────────────────────────────────

test('the real-catalog fixtures are actually real (names exist in seed data)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const serverDir = path.resolve(__dirname, '..');
  const sources = [
    'scripts/seed.js',
    'scripts/seed-brands.js',
    'scripts/seed-sale-products.js',
    'data/catalog-taxonomy-products.js',
  ].map((rel) => fs.readFileSync(path.join(serverDir, rel), 'utf8')).join('\n');
  const auditOnly = new Set([
    'Voss Still Water', 'Sea Moss Ginger Drink', 'Chivita Orange Juice', 'Fayrouz Pear Malt',
  ]);
  for (const product of CATALOG) {
    if (auditOnly.has(product.name)) continue;
    const brand = product.brand.name;
    assert.ok(
      sources.includes(product.name) || sources.includes(brand),
      `${product.name} / ${brand} must exist in the real seed data`,
    );
  }
});
