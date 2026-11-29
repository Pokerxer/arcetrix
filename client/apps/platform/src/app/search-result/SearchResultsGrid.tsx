'use client';
import ProductCard from '@/components/Product/Card';
import { ProductCardSkeleton } from '@/components/Product/Card/Skeleton';
import type { ProductType } from '@/types/product.types';

interface SearchResultsGridProps {
  products: ProductType[];
  loading: boolean;
  offset: number;
  total: number;
}

export default function SearchResultsGrid({ products, loading, offset, total }: SearchResultsGridProps) {
  if (loading) {
    return (
      <div role="status" aria-label="Searching drinks" className="grid lg:grid-cols-4 sm:grid-cols-3 grid-cols-2 sm:gap-[30px] gap-[20px]">
        <ProductCardSkeleton count={12} />
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-gray-500 mb-4" aria-live="polite">
        Showing {offset + 1}–{Math.min(offset + products.length, total)} of {total} drinks
      </p>
      <div className="grid lg:grid-cols-4 sm:grid-cols-3 grid-cols-2 sm:gap-[30px] gap-[20px]">
        {products.map((item) => (
          <ProductCard key={item.id || item._id} data={item} type="grid" showOutOfStock />
        ))}
      </div>
    </>
  );
}
