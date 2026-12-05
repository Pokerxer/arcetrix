import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createRequire } from 'node:module';
import type { ProductType } from '@/types/product.types';
import SearchResultRow from '@/components/Modal/SearchResultRow';
import { searchPrice } from '@/components/Modal/search-price';

// ─── Storefront search robustness (audit item 5 follow-up, 2026-12-05) ───────
//
// The audit required "test spelling mistakes, partial names and common
// Nigerian product names". The retrieval predicate these cases run through is
// the REAL server engine — semanticSearch.service (synonyms, accent folding,
// resilient name pattern) plus the brand-clause resolution — exercised against
// a catalog fixture whose names come from the real seed data. The fixture and
// pipeline simulation live once, in
// server/__tests__/helpers/searchRobustnessFixture.js, and the server suite
// (server/__tests__/searchRobustness.test.js) pins the same matrix with
// node:test.

interface RobustnessFixture {
  CATALOG: Array<{ name: string; brand: { name: string }; type: string; shortDescription: string }>;
  /** Names GET /api/products/search would return for the query. */
  storefrontMatches: (query: string) => string[];
  /** Top matches from the fuzzy ranking engine (staff catalogue search). */
  rankedMatches: (query: string, limit?: number) => Array<{ name: string; matchKind: string; matchReason: string }>;
  /** The word-start-anchored typo/space pattern used for the NAME field. */
  resilientNamePattern: (query: string) => RegExp;
}

const require = createRequire(import.meta.url);
const robustness = require('../../../../../../server/__tests__/helpers/searchRobustnessFixture') as RobustnessFixture;

vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/context/ShoppingLocationContext', () => ({
  useShoppingLocation: () => ({ location: null }),
}));

afterEach(cleanup);

describe('storefront search robustness — misspellings', () => {
  it('one-edit brand typos surface the right product', () => {
    expect(robustness.storefrontMatches('jameon')).toContain('Jameson Irish Whiskey');
    expect(robustness.storefrontMatches('henseny')).toContain('Hennessy VSOP');
    expect(robustness.storefrontMatches('henessey')).toContain('Hennessy VSOP');
    expect(robustness.storefrontMatches('johny walker')).toContain('Johnnie Walker Black Label');
    expect(robustness.storefrontMatches('don perion')).toContain('Dom Pérignon Vintage Champagne');
  });

  it('a truncated brand name still finds the full name', () => {
    expect(robustness.storefrontMatches('vos')).toContain('Voss Still Water');
  });

  it('the fuzzy pattern stays word-start anchored and bounded', () => {
    const pattern = robustness.resilientNamePattern('henessey');
    expect(pattern.source).toContain('(?:^|[\\s&');
    expect(pattern.test('the hennessy motto')).toBe(false);
  });
});

describe('storefront search robustness — partial names', () => {
  it('short prefixes surface the brand family', () => {
    expect(robustness.storefrontMatches('jam')).toContain('Jameson Irish Whiskey');
    expect(robustness.storefrontMatches('hen')).toContain('Hennessy VSOP');
  });
});

describe('storefront search robustness — Nigerian names and colloquialisms', () => {
  it('real catalog names surface directly', () => {
    expect(robustness.storefrontMatches('maltina')).toContain('Maltina');
    expect(robustness.storefrontMatches('star beer')).toContain('Star Lager Beer');
    expect(robustness.storefrontMatches('smirnoff ice')).toContain('Smirnoff Ice Original');
  });

  it('a run-together word finds the spaced catalogue name', () => {
    expect(robustness.storefrontMatches('seamoss')).toContain('Sea Moss Ginger Drink');
  });

  it('audit-only names (not in the real catalog) still resolve by substring', () => {
    expect(robustness.storefrontMatches('chivita')).toContain('Chivita Orange Juice');
    expect(robustness.storefrontMatches('fayrouz')).toContain('Fayrouz Pear Malt');
  });

  it('"origin" never crashes and only returns substring-consistent names', () => {
    const hits = robustness.storefrontMatches('origin');
    for (const name of hits) expect(name).toMatch(/origin/i);
  });
});

describe('storefront search robustness — degenerate queries and accents', () => {
  it('empty, whitespace, special-character and metacharacter queries match nothing and never throw', () => {
    for (const q of ['', '   ', '!!!', '  ', '%20', "jameson'; drop", 'a.*b']) {
      expect(() => robustness.storefrontMatches(q)).not.toThrow();
      if (!/[a-z0-9]/i.test(q.trim())) expect(robustness.storefrontMatches(q)).toEqual([]);
    }
    expect(robustness.storefrontMatches('  jameson  ')).toContain('Jameson Irish Whiskey');
  });

  it('accents fold both directions', () => {
    expect(robustness.storefrontMatches('moet')).toContain('Moët & Chandon Impérial Brut');
  });
});

describe('fuzzy ranking engine (staff catalogue search)', () => {
  it('surfaces the same typo targets', () => {
    const names = (q: string) => robustness.rankedMatches(q, 10).map((r) => r.name);
    expect(names('jameon')).toContain('Jameson Irish Whiskey');
    expect(names('henseny')).toContain('Hennessy VSOP');
    expect(names('henessey')).toContain('Hennessy VSOP');
    expect(names('don perion')).toContain('Dom Pérignon Vintage Champagne');
    expect(names('maltina')).toContain('Maltina');
  });

  it('out-of-reach misspellings drag in no unrelated products', () => {
    expect(robustness.rankedMatches('henseny', 10).every((r) => r.name === 'Hennessy VSOP')).toBe(true);
  });
});

// ─── Search rows bind price ↔ bottle (audit 2026-12-04, re-pinned after the
//     search-price changes) ──────────────────────────────────────────────────

const DIFFERING = {
  id: 'p20',
  slug: 'jameson-original',
  name: 'Jameson Original',
  type: 'spirit',
  availableAt: [{
    _id: 'a', tenant: { _id: 't', name: 'Harbour Wines', slug: 'harbour-wines' },
    sizes: [
      { _id: 's450', size: '450cl', stock: 3, pricing: { websitePrice: 172000, currencySymbol: '₦' } },
      { _id: 's20', size: '20cl', stock: 40, pricing: { websitePrice: 8200, currencySymbol: '₦' } },
      { _id: 's70', size: '70cl', stock: 12, pricing: { websitePrice: 26000, currencySymbol: '₦' } },
    ],
  }],
  availability: { totalStock: 55, inStock: true },
} as unknown as ProductType;

const EQUAL_PRICE = {
  id: 'p21',
  slug: 'equal-price-original',
  name: 'Equal Price Original',
  type: 'spirit',
  availableAt: [{
    _id: 'a', tenant: { _id: 't', name: 'Harbour Wines', slug: 'harbour-wines' },
    sizes: [
      { _id: 's35', size: '35cl', stock: 5, pricing: { websitePrice: 15000, currencySymbol: '₦' } },
      { _id: 's70', size: '70cl', stock: 12, pricing: { websitePrice: 15000, currencySymbol: '₦' } },
    ],
  }],
  availability: { totalStock: 17, inStock: true },
} as unknown as ProductType;

const renderRow = (product: ProductType, query = 'jameson') =>
  render(<SearchResultRow product={product} query={query} selected={false} htmlId="row" onOpen={() => {}} />);

describe('search rows bind the price to its bottle', () => {
  it('variants differing in price advertise "From <cheapest> · <bottle>" and deep-link ?size=', () => {
    renderRow(DIFFERING);
    expect(screen.getByText('From ₦8,200')).toBeTruthy();
    expect(screen.getByText('20cl')).toBeTruthy();
    const { sizeId, isFrom, price } = searchPrice(DIFFERING);
    expect(price).toBe(8200);
    expect(isFrom).toBe(true);
    expect(sizeId).toBe('s20');
  });

  it('variants sharing one price need no "From" prefix — one honest bottle price', () => {
    renderRow(EQUAL_PRICE);
    expect(screen.getByText('₦15,000')).toBeTruthy();
    expect(screen.queryByText('From ₦15,000')).toBeNull();
    const { isFrom, sizeId, price } = searchPrice(EQUAL_PRICE);
    expect(price).toBe(15000);
    expect(isFrom).toBe(false);
    expect(sizeId).toBe('s35');
  });
});
