import { describe, expect, it } from 'vitest';
import {
  buildFacetTaxonomy,
  dedupeFacetValues,
  facetLabel,
  foldCounts,
  foldFacetValues,
  groupLetters,
  humanizeFacetLabel,
  isNonBeverageCategory,
} from './filterTaxonomy';

describe('label hygiene', () => {
  it('title-cases raw slugs', () => {
    expect(humanizeFacetLabel('blended-malt-scotch')).toBe('Blended Malt Scotch');
    expect(humanizeFacetLabel('ready_to_drink')).toBe('Ready To Drink');
  });

  it('strips trailing numeric data-entry suffixes for display', () => {
    expect(facetLabel('blended-malt-scotch-1')).toBe('Blended Malt Scotch');
    expect(facetLabel('label-5')).toBe('Label');
    // Digits inside the name are real ("Aged 21 Year Scotch").
    expect(facetLabel('aged-21-year-scotch')).toBe('Aged 21 Year Scotch');
  });

  it('keeps DB names verbatim and fixes a lowercase first letter', () => {
    expect(facetLabel('peated-scotch', 'peated Scotch')).toBe('Peated Scotch');
    expect(facetLabel('rose-wine', 'Rosé Wine')).toBe('Rosé Wine');
  });
});

describe('dedupe', () => {
  it('collapses case/whitespace/numeric-suffix variants into the shortest member', () => {
    const families = dedupeFacetValues([
      { value: 'blended-malt-scotch', label: 'Blended Malt Scotch' },
      { value: 'blended-malt-scotch-1', label: 'Blended Malt Scotch' },
      { value: 'prestige-cuvee', label: 'Prestige Cuvée' },
      { value: 'prestige-cuvee-1', label: 'Prestige Cuvée' },
    ]);
    expect(families.map((f) => f.canonical)).toEqual(['blended-malt-scotch', 'prestige-cuvee']);
    expect(families[0].members).toEqual(['blended-malt-scotch', 'blended-malt-scotch-1']);
    expect(families[0].label).toBe('Blended Malt Scotch');
  });

  it('keeps genuinely different labels apart', () => {
    const families = dedupeFacetValues([
      { value: 'port-wine', label: 'Port Wine' },
      { value: 'fortified-wine', label: 'Fortified Wine' },
    ]);
    expect(families).toHaveLength(2);
  });
});

describe('beverage-only rule', () => {
  it('excludes retail leftovers and vape stock', () => {
    expect(isNonBeverageCategory({ slug: 'beauty-grooming', type: 'beauty' })).toBe(true);
    expect(isNonBeverageCategory({ slug: 'home-living', type: 'home' })).toBe(true);
    expect(isNonBeverageCategory({ slug: 'snacks-treats', type: 'snack' })).toBe(true);
    expect(isNonBeverageCategory({ slug: 'vapes-e-cigarettes', type: 'accessories' })).toBe(true);
    expect(isNonBeverageCategory({ slug: 'fashion-streetwear', type: undefined })).toBe(true);
    // Beverage goods and drink-adjacent bar extras stay.
    expect(isNonBeverageCategory({ slug: 'scotch', type: 'scotch' })).toBe(false);
    expect(isNonBeverageCategory({ slug: 'glassware', type: 'glassware' })).toBe(false);
    expect(isNonBeverageCategory({ slug: 'gift-sets-hampers', type: 'gift_set' })).toBe(false);
  });
});

describe('buildFacetTaxonomy', () => {
  const taxonomy = buildFacetTaxonomy(
    [
      { slug: 'wine', name: 'Wine', type: 'wine' },
      { slug: 'sparkling-wine', name: 'Sparkling Wine', type: 'sparkling_wine' },
      { slug: 'champagne', name: 'Champagne', type: 'champagne' },
      { slug: 'scotch', name: 'Scotch', type: 'scotch' },
      { slug: 'beer', name: 'Beer', type: 'beer' },
      { slug: 'liqueurs', name: 'Liqueurs', type: 'liqueur' },
      { slug: 'soft-drinks', name: 'Soft Drinks', type: 'soft_drink' },
      { slug: 'glassware', name: 'Glassware', type: 'glassware' },
      { slug: 'cocktail-serving-accessories', name: 'Cocktail Serving Accessories', type: 'accessories' },
      { slug: 'ready-to-drink-cocktails', name: 'Ready To Drink Cocktails', type: 'cocktail' },
      { slug: 'beauty-grooming', name: 'Beauty & Grooming', type: 'beauty' },
      { slug: 'vapes-e-cigarettes', name: 'Vapes & E-Cigarettes', type: 'accessories' },
    ],
    [
      { slug: 'red-wine', name: 'Red Wine', parent: { slug: 'wine', name: 'Wine' } },
      { slug: 'single-malt-scotch', name: 'Single Malt Scotch', parent: { slug: 'scotch', name: 'Scotch' } },
      { slug: 'single-malt-scotch-1', name: 'Single Malt Scotch', parent: { slug: 'scotch', name: 'Scotch' } },
      // Orphan: parent category not in the (beverage) category set.
      { slug: 'mystery-sub', name: 'Mystery', parent: { slug: 'beauty-grooming', name: 'Beauty & Grooming' } },
    ],
    [{ name: 'Macallan' }, { name: 'label 5' }],
  );

  it('produces the small parent-group set, in family order', () => {
    expect(taxonomy.groups.map((g) => g.label)).toEqual([
      'Champagne & Sparkling',
      'Beer & Cider',
      'Wine',
      'Spirits',
      'Bar Extras & Gifts',
      'Liqueurs & RTDs',
      'Soft Drinks & Mixers',
    ]);
  });

  it('groups sparkling wine under champagne, not wine', () => {
    const champagne = taxonomy.groups.find((g) => g.key === 'champagne-sparkling');
    expect(champagne?.categories.map((c) => c.value)).toEqual(['champagne', 'sparkling-wine']);
  });

  it('keeps cocktail accessories in Bar Extras while RTD cocktails go to Liqueurs & RTDs', () => {
    const barExtras = taxonomy.groups.find((g) => g.key === 'bar-extras');
    expect(barExtras?.categories.map((c) => c.value))
      .toContain('cocktail-serving-accessories');
    const rtds = taxonomy.groups.find((g) => g.key === 'liqueurs-rtds');
    expect(rtds?.categories.map((c) => c.value))
      .toEqual(['liqueurs', 'ready-to-drink-cocktails']);
  });

  it('excludes non-beverage categories from every group', () => {
    for (const group of taxonomy.groups) {
      for (const category of group.categories) {
        expect(category.value).not.toBe('beauty-grooming');
        expect(category.value).not.toBe('vapes-e-cigarettes');
      }
    }
  });

  it('hides subcategories of non-beverage parents and dedupes the rest', () => {
    const scotch = taxonomy.groups.find((g) => g.key === 'spirits');
    const family = scotch?.subFamilies.find((f) => f.parentSlug === 'scotch');
    expect(family?.options.map((o) => o.value)).toEqual(['single-malt-scotch']);
    expect(taxonomy.subParents['single-malt-scotch-1']).toBe('scotch');
    expect(taxonomy.subParents['mystery-sub']).toBeUndefined();
  });

  it('exposes aliases and fold maps only for collapsed values', () => {
    expect(taxonomy.aliases['single-malt-scotch']).toEqual(['single-malt-scotch', 'single-malt-scotch-1']);
    expect(taxonomy.fold['single-malt-scotch-1']).toBe('single-malt-scotch');
    expect(taxonomy.aliases['scotch']).toBeUndefined();
  });

  it('labels facet values from DB names', () => {
    expect(taxonomy.labels['red-wine']).toBe('Red Wine');
    expect(taxonomy.labels['single-malt-scotch']).toBe('Single Malt Scotch');
  });

  it('groups brands alphabetically with human labels', () => {
    const letters = taxonomy.brandGroups.map((g) => g.letter);
    expect(letters).toEqual(['L', 'M']);
    expect(taxonomy.brandGroups[0].options[0]).toEqual({ value: 'label 5', label: 'Label' });
  });
});

describe('folding', () => {
  it('folds facet value lists onto canonical values, deduping order-preserving', () => {
    expect(foldFacetValues(['a-1', 'a', 'b'], { 'a-1': 'a' })).toEqual(['a', 'b']);
    expect(foldFacetValues(['x'], {})).toEqual(['x']);
  });

  it('sums variant counts into the canonical value', () => {
    expect(foldCounts({ a: 3, 'a-1': 2, b: 1 }, { 'a-1': 'a' })).toEqual({ a: 5, b: 1 });
  });
});

describe('groupLetters', () => {
  it('buckets by first letter and gathers non-letters last', () => {
    const groups = groupLetters([
      { value: 'Macallan', label: 'Macallan' },
      { value: '19 Crimes', label: '19 Crimes' },
      { value: 'Moët', label: 'Moët' },
    ]);
    expect(groups.map((g) => g.letter)).toEqual(['M', '#']);
  });
});
