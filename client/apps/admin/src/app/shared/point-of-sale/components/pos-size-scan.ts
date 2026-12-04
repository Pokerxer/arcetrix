import type { POSProduct, POSSize } from '../types';

type ScanSize = Pick<POSSize, '_id' | 'sku' | 'barcode'>;
type ScanProduct = Pick<POSProduct, 'sku' | 'sellWithoutSizeVariants'> & {
  sizes?: ScanSize[];
};

export function findPOSScanMatch<Product extends ScanProduct>(
  products: readonly Product[],
  input: string
): { product: Product; size?: NonNullable<Product['sizes']>[number] } | undefined {
  const code = input.trim();
  if (!code) return;

  // A printed barcode identifies the size even if another item uses it as a SKU.
  for (const product of products) {
    const size = product.sizes?.find((size) => size.barcode === code);
    if (size) return { product, size };
  }

  const sku = code.toUpperCase();
  for (const product of products) {
    if (
      (!product.sizes?.length || product.sellWithoutSizeVariants) &&
      product.sku?.toUpperCase() === sku
    ) {
      return { product };
    }
    const size = product.sizes?.find((size) => size.sku?.toUpperCase() === sku);
    if (size) return { product, size };
  }
}
