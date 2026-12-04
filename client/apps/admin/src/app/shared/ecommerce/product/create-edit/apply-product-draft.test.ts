import { describe, expect, it } from 'vitest';
import { productDraftUpdates } from './apply-product-draft';

describe('main product AI draft', () => {
  it('includes fields from the individual buttons and retains confirmed zero and false', () => {
    const result = Object.fromEntries(productDraftUpdates({
      abv: 0,
      isAlcoholic: false,
      standardSizes: ['700ml'],
      servingSize: '25 ml',
      servingsPerContainer: 28,
      finish: 'Sherry casks',
      isDietary: { vegan: false, organic: null },
      nutritionalInfo: { sugar: 0, protein: null },
      tastingNotes: { nose: ['baked apple'], palate: [] },
      servingSuggestions: { mixers: ['Soda water'] },
      tags: ['single malt'],
      metaDescription: 'An oak-matured malt.',
      metaKeywords: ['single malt whisky'],
    }, {}));

    expect(result).toEqual({
      abv: 0, isAlcoholic: false, standardSizes: ['700ml'],
      servingSize: '25 ml', servingsPerContainer: 28, finish: 'Sherry casks',
      'isDietary.vegan': false, 'nutritionalInfo.sugar': 0,
      'tastingNotes.nose': ['baked apple'], 'servingSuggestions.mixers': ['Soda water'],
      tags: ['single malt'], metaDescription: 'An oak-matured malt.',
      metaKeywords: ['single malt whisky'],
    });
  });

  it('preserves blank fields, record identity, prices, and other specifications', () => {
    const result = Object.fromEntries(productDraftUpdates({
      name: 'New name', slug: 'new-slug', brand: 'Brand label',
      basePrice: 1000, volumeMl: null, flavorProfile: [], description: '  ',
      specifications: { material: 'Glass', volume: ' ' },
    }, { color: 'Clear', volume: '700 ml' }));

    expect(result).toEqual({
      specifications: { color: 'Clear', material: 'Glass', volume: '700 ml' },
    });
  });
});
