import { describe, expect, it } from 'vitest';
import { productFormSchema } from './create-product.schema';

describe('product servings per container', () => {
  const schema = productFormSchema.pick({ servingsPerContainer: true });

  it.each([NaN, ''])('saves an emptied number input (%s) as a clear', (value) => {
    expect(schema.parse({ servingsPerContainer: value })).toEqual({
      servingsPerContainer: null,
    });
  });

  it('preserves a typed or generated count and accepts an omitted value', () => {
    expect(schema.parse({ servingsPerContainer: 28 })).toEqual({
      servingsPerContainer: 28,
    });
    expect(schema.parse({})).toEqual({});
  });

  it('rejects invalid nonblank values', () => {
    expect(schema.safeParse({ servingsPerContainer: 'unknown' }).success).toBe(false);
    expect(schema.safeParse({ servingsPerContainer: Infinity }).success).toBe(false);
  });
});

describe('blank optional numbers on a generated product draft', () => {
  const schema = productFormSchema.pick({ abv: true, proof: true, volumeMl: true, nutritionalInfo: true });

  it('clears empty beverage and nutrition inputs and preserves recorded zero', () => {
    expect(schema.parse({
      abv: 0, proof: NaN, volumeMl: NaN,
      nutritionalInfo: { calories: NaN, sugar: 0, sodium: NaN },
    })).toEqual({
      abv: 0, proof: null, volumeMl: null,
      nutritionalInfo: { calories: null, sugar: 0, sodium: null },
    });
  });
});
