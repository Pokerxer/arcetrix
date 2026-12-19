import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { withServerMarket } from '@/lib/market/server';
import { newArrivalsMetadata } from '@/lib/newArrivalsMetadata';

export const metadata = newArrivalsMetadata;

type Arrival = { slug: string; name: string };

function isArrival(value: unknown): value is Arrival {
  if (!value || typeof value !== 'object' || !('slug' in value) || !('name' in value)) return false;
  return typeof value.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.slug) &&
    typeof value.name === 'string' && Boolean(value.name.trim());
}

async function recentProducts(): Promise<Arrival[] | null> {
  const api = process.env.NEXT_PUBLIC_API_URL;
  if (!api) return null;
  try {
    const response = await fetch(`${api}/api/products/new-arrivals?limit=24&days=30`, await withServerMarket({
      next: { revalidate: 300 },
    }));
    if (!response.ok) return null;
    const payload = await response.json();
    if (!payload.success || !Array.isArray(payload.data?.products)) return null;
    const products: Arrival[] = payload.data.products.filter(isArrival);
    return Array.from(new Map(products.map(({ slug, name }) => [slug, { slug, name }])).values());
  } catch {
    return null;
  }
}

export default async function NewArrivalsPage() {
  if ((await headers()).get('x-tenant-slug')) notFound();
  const products = await recentProducts();

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold">New Drinks Arrivals</h1>
        <p className="max-w-2xl">Explore drinks added to DrinksHarbour in the last 30 days. Open a product to check bottle sizes, seller prices and current availability.</p>
      </header>
      {products?.length ? (
        <ul aria-label="Recently added drinks" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map(({ slug, name }) => (
            <li key={slug}>
              <Link href={`/product/${slug}`} prefetch={false}
                className="block h-full rounded-xl border border-gray-200 px-4 py-3 font-medium underline-offset-4 hover:underline">
                {name}
              </Link>
            </li>
          ))}
        </ul>
      ) : <p>{products ? 'There are no recent additions to show right now.' : 'The recent additions list is temporarily unavailable.'}</p>}
      <nav aria-label="More ways to browse drinks" className="flex flex-wrap gap-4 underline underline-offset-4">
        <Link href="/shop">Browse all drinks</Link>
        <Link href="/categories">Shop by category</Link>
        <Link href="/deals">See current deals</Link>
      </nav>
    </main>
  );
}
