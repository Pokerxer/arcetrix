import { expect, test } from 'vitest';
import { findPOSScanMatch } from './pos-size-scan';

const catalogue = [
  { sku: '00123', sellWithoutSizeVariants: true, sizes: [] },
  {
    sku: 'BOTTLE',
    sellWithoutSizeVariants: false,
    sizes: [
      { _id: 'small', sku: '00123', barcode: '123' },
      { _id: 'large', sku: 'LARGE', barcode: '00123' },
      { _id: 'gift', barcode: 'Gift' },
      { _id: 'gift-lowercase', barcode: 'gift' },
    ],
  },
];

test('finds the exact size barcode before any SKU and preserves leading zeros', () => {
  expect(findPOSScanMatch(catalogue, ' 00123 ')).toEqual({
    product: catalogue[1],
    size: catalogue[1].sizes[1],
  });
  expect(findPOSScanMatch(catalogue, '123')?.size?._id).toBe('small');
  expect(findPOSScanMatch(catalogue, 'gift')?.size?._id).toBe('gift-lowercase');
});

test('retains exact SKU lookup and does not select a default size for a partial match', () => {
  expect(findPOSScanMatch(catalogue, 'large')?.size?._id).toBe('large');
  expect(findPOSScanMatch(catalogue, 'BOTTLE')).toBeUndefined();
  expect(findPOSScanMatch(catalogue, '012')).toBeUndefined();
  expect(findPOSScanMatch(catalogue, ' ')).toBeUndefined();
  expect(findPOSScanMatch([catalogue[0]], '00123')?.product).toBe(catalogue[0]);
});
