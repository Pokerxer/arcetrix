'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { money, productId, purchasableOffers } from '@/components/Merchandising/offers';
import { signalWithTimeout } from '@/lib/abortSignal';
import type { ExtraProduct } from '@/lib/wizardState';
import type { ProductType } from '@/types/product.types';
import { catalogueSearchUrl } from '../useCatalogueOffers';
import QuantityInput from './QuantityInput';

const CACHE = new Map<string, { at: number; products: ExtraProduct[] }>();
const CACHE_MS = 5 * 60 * 1000;

/** A shop card → a pickable item: the cheapest in-stock listing (display price only). */
export function extraProductFromCard(product: ProductType): Omit<ExtraProduct, 'quantity'> | null {
  const id = productId(product);
  const offer = [...purchasableOffers(product)].sort((a, b) => a.price - b.price)[0];
  if (!id || !product.slug || !product.name?.trim() || !offer) return null;
  const image = product.primaryImage?.url ?? product.images?.[0]?.url;
  const size = String(offer.size.displayName || offer.size.size || '').trim();
  return { id, slug: product.slug, name: product.name.trim(), ...(image ? { image } : {}), ...(size && !/^unit/i.test(size) ? { size } : {}), price: offer.price };
}

/** Pick glassware / decanters / snacks without leaving the planner: the
 * category's in-stock products, tap Add, then set the quantity. */
export default function ExtraShopPicker({ category, label, chosen, onChange }: { category: string; label: string; chosen: ExtraProduct[]; onChange: (next: ExtraProduct[]) => void }) {
  const [state, setState] = useState<{ status: 'loading' | 'done' | 'failed'; products: ExtraProduct[] }>({ status: 'loading', products: [] });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const origin = process.env.NEXT_PUBLIC_API_URL;
    if (!origin) { setState({ status: 'failed', products: [] }); return; }
    const url = catalogueSearchUrl(origin, category, { limit: 12 });
    const cached = CACHE.get(url);
    if (cached && Date.now() - cached.at < CACHE_MS) { setState({ status: 'done', products: cached.products }); return; }
    const controller = new AbortController();
    setState({ status: 'loading', products: [] });
    fetch(url, { signal: signalWithTimeout(controller.signal, 12000) })
      .then(response => { if (!response.ok) throw new Error('Shop search failed'); return response.json(); })
      .then((body: { data?: { products?: ProductType[] } }) => {
        const products = (body.data?.products ?? []).map(extraProductFromCard).filter((entry): entry is Omit<ExtraProduct, 'quantity'> => entry !== null).map(entry => ({ ...entry, quantity: 1 }));
        CACHE.set(url, { at: Date.now(), products });
        setState({ status: 'done', products });
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        console.error('[occasion planner] add-on products failed for', category, error);
        setState({ status: 'failed', products: [] });
      });
    return () => controller.abort();
  }, [category, attempt]);

  const quantityOf = (id: string) => chosen.find(entry => entry.id === id)?.quantity ?? 0;
  function setQuantity(product: ExtraProduct, quantity: number) {
    const next = Math.max(0, Math.min(999, Math.round(quantity)));
    const rest = chosen.filter(entry => entry.id !== product.id);
    onChange(next > 0 ? [...rest, { ...product, quantity: next }] : rest);
  }
  const total = chosen.reduce((sum, entry) => sum + entry.price * entry.quantity, 0);

  return <div className="border-t border-[#7c1d1d]/10 px-4 pb-3 pt-2">
    <div className="flex items-baseline justify-between gap-2">
      <p className="text-xs font-semibold text-gray-700">Pick from the shop</p>
      {total > 0 && <p className="text-xs font-bold text-gray-950">≈ {money(total)}</p>}
    </div>
    {state.status === 'loading' && <p className="mt-2 text-xs text-gray-500">Loading {label.toLowerCase()}…</p>}
    {state.status === 'failed' && <p className="mt-2 text-xs text-gray-600">Couldn&apos;t load the shop. <button type="button" onClick={() => setAttempt(value => value + 1)} className="min-h-[44px] font-semibold text-[#7c1d1d] underline">Try again</button></p>}
    {state.status === 'done' && !state.products.length && <p className="mt-2 text-xs text-gray-600">Nothing in stock right now — our team can source it.</p>}
    {state.products.length > 0 && <ul className="-mx-4 mt-2 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0">
      {state.products.map(product => {
        const quantity = quantityOf(product.id);
        return <li key={product.id} className={`flex w-[15rem] shrink-0 snap-start items-center gap-2.5 rounded-lg border bg-white p-2 sm:w-auto ${quantity ? 'border-[#7c1d1d]' : 'border-gray-200'}`}>
          <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-white">
            {product.image ? <Image src={product.image} alt="" fill sizes="56px" className="object-contain" /> : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 block text-xs font-semibold leading-4 text-gray-900">{product.name}</span>
            <span className="mt-0.5 block text-xs text-gray-600">{product.size ? `${product.size} · ` : ''}{money(product.price)}</span>
            {quantity > 0
              ? <span className="mt-1 flex items-center gap-1">
                <button type="button" aria-label={`Fewer ${product.name}`} onClick={() => setQuantity(product, quantity - 1)} className="flex h-[44px] w-[36px] items-center justify-center rounded-md border border-gray-200 text-sm font-bold text-gray-700">−</button>
                <QuantityInput value={quantity} max={999} label={`${product.name} quantity`} onCommit={value => setQuantity(product, value)} className="w-12" />
                <button type="button" aria-label={`More ${product.name}`} onClick={() => setQuantity(product, quantity + 1)} className="flex h-[44px] w-[36px] items-center justify-center rounded-md bg-[#7c1d1d] text-sm font-bold text-white">+</button>
              </span>
              : <button type="button" onClick={() => setQuantity(product, 1)} className="mt-1 min-h-[44px] rounded-md border border-[#7c1d1d] px-3 text-xs font-semibold text-[#7c1d1d] hover:bg-[#7c1d1d]/5">Add</button>}
          </span>
        </li>;
      })}
    </ul>}
    <Link href={`/shop?category=${encodeURIComponent(category)}`} target="_blank" rel="noopener" className="mt-1 inline-flex min-h-[44px] items-center text-xs font-semibold text-[#7c1d1d] underline">See all {label.toLowerCase()} in the shop</Link>
  </div>;
}
