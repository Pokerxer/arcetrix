'use client';

// Shop-page engagement pieces (Stage 3 of the storefront engagement redesign).
// Marketplace only — Shop renders them when its `marketplace` prop is set, so
// tenant subdomains keep today's page. Logic lives in shop-engagement.ts.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PiArrowRight, PiCheersFill, PiHeart, PiScales, PiWhatsappLogo, PiX } from 'react-icons/pi';
import { useWishlist } from '@/context/WishlistContext';
import { useCompare } from '@/context/CompareContext';
import { buildWhatsAppUrl } from '@/components/WhatsApp/whatsappLink';
import {
  TASTE_CHIPS, activeTasteChip, tasteChipHref, bottleRequestMessage, recentTrayItems,
  BUDGET_CHIP, budgetChipActive, budgetChipHref, type RecentTrayItem,
} from './shop-engagement';

const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202]';

/** Taste chips under the toolbar — each one sets the existing `?flavor=` filter — plus the "Under ₦25k" budget chip (`?maxPrice=`). */
export function ShopTasteChips() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const active = activeTasteChip(searchParams.get('flavor'));
  const budgetOn = budgetChipActive(search);
  const chipClass = (on: boolean) =>
    `min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${focusRing} ${
      on
        ? 'border-[#b20202] bg-[#b20202] text-white'
        : 'border-gray-300 bg-white text-gray-800 hover:border-[#b20202]/50 hover:text-[#b20202]'
    }`;

  return (
    <div role="group" aria-label="Shop by taste and budget" className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 sm:mt-5 [scrollbar-width:none]">
      {TASTE_CHIPS.map(({ label }) => {
        const on = active === label;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => router.replace(tasteChipHref(pathname, search, label), { scroll: false })}
            className={chipClass(on)}
          >
            {label}
          </button>
        );
      })}
      {/* `?maxPrice=` — the API filters prices before paging, so counts and pages stay right. */}
      <button
        type="button"
        aria-pressed={budgetOn}
        onClick={() => router.replace(budgetChipHref(pathname, search), { scroll: false })}
        className={chipClass(budgetOn)}
      >
        {BUDGET_CHIP.label}
      </button>
    </div>
  );
}

/** "Planning a party?" link to the occasion planner, placed after the first 8 products. */
export function ShopPlannerBanner() {
  return (
    <Link
      href="/occasions"
      className={`mt-5 flex flex-col gap-3 rounded-2xl bg-gradient-to-r from-red-500 to-orange-500 p-5 text-white sm:mt-7 sm:flex-row sm:items-center sm:justify-between sm:p-6 ${focusRing}`}
    >
      <span className="flex items-start gap-3">
        <PiCheersFill aria-hidden="true" className="mt-0.5 h-7 w-7 shrink-0" />
        <span>
          <span className="block text-lg font-bold sm:text-xl">Planning a party?</span>
          <span className="block text-sm text-white/90">Tell us the guest count and budget. We’ll build the bottle list.</span>
        </span>
      </span>
      <span className="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-white px-5 text-sm font-bold text-red-600 sm:self-auto">
        Open the occasion planner <PiArrowRight aria-hidden="true" />
      </span>
    </Link>
  );
}

/** "Can't find your bottle?" — drafts a WhatsApp message to the order desk. Never sends by itself. */
export function ShopBottleRequest({ initialQuery = '' }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    window.open(buildWhatsAppUrl(bottleRequestMessage(query)), '_blank', 'noopener,noreferrer');
  };

  return (
    <section aria-labelledby="shop-bottle-request" className="mt-8 flex flex-col gap-4 rounded-2xl bg-gray-50 p-5 sm:p-6 md:flex-row md:items-center">
      <div className="md:flex-1">
        <h2 id="shop-bottle-request" className="text-lg font-bold text-gray-900 sm:text-xl">Can’t find your bottle?</h2>
        <p className="mt-1 text-sm text-gray-600">Tell us what you want. We’ll source it and send you a price on WhatsApp.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row md:flex-1">
        <label htmlFor="shop-bottle-request-input" className="sr-only">Drink you’re looking for</label>
        <input
          id="shop-bottle-request-input"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          maxLength={200}
          placeholder="e.g. Macallan 18, 70cl"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3.5 text-[16px] text-gray-900 placeholder:text-gray-400 sm:text-sm"
        />
        <button
          type="submit"
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#b20202] px-5 text-sm font-bold text-white hover:bg-[#8a0101] ${focusRing}`}
        >
          <PiWhatsappLogo aria-hidden="true" className="h-4 w-4" />
          Request it
        </button>
      </form>
    </section>
  );
}

const RECENT_KEY = 'drinksharbour_recently_viewed';
const DISMISS_KEY = 'dh_shop_recent_bar_dismissed';

/**
 * Bottom bar with recently viewed bottles, the saved (wishlist) count and a
 * Compare link. Client-only (localStorage), so it renders nothing until
 * mounted — no hydration mismatch. Hidden when there is nothing to show, and
 * for the rest of the session once dismissed.
 *
 * `position: sticky` can't work here: <body> has `overflow-x: hidden`, which
 * makes it the sticky container, and body itself never scrolls. So the bar is
 * `fixed` and shown only while the block it is rendered in (the product
 * listing) fills the middle of the screen — never over the hero or footer.
 */
export function ShopRecentBar() {
  const { wishlistCount } = useWishlist();
  const { compareCount } = useCompare();
  const [items, setItems] = useState<RecentTrayItem[] | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [inView, setInView] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    try {
      setItems(recentTrayItems(localStorage.getItem(RECENT_KEY)));
      setDismissed(sessionStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setItems([]);
    }
  }, []);

  useEffect(() => {
    const block = anchor.current?.parentElement;
    if (!block || typeof IntersectionObserver === 'undefined') return;
    // Only while the listing fills the middle of the screen — not when its top
    // edge peeks in under the hero, nor once the footer is coming up.
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '-45% 0px -45% 0px' },
    );
    observer.observe(block);
    return () => observer.disconnect();
  }, []);

  const empty = items === null || (!items.length && !wishlistCount && !compareCount);
  const anchorEl = <span ref={anchor} aria-hidden="true" className="hidden" />;
  if (empty || dismissed || !inView) return anchorEl;

  const dismiss = () => {
    setDismissed(true);
    try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch { /* private mode */ }
  };

  return (
    <>
    {anchorEl}
    <aside
      aria-label="Recently viewed and saved"
      className="fixed inset-x-3 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-30 rounded-2xl border border-gray-200 bg-white shadow-[0_6px_24px_rgba(17,24,39,0.12)] lg:inset-x-auto lg:bottom-5 lg:left-1/2 lg:w-[min(42rem,calc(100vw-20rem))] lg:-translate-x-1/2"
    >
      <div className="flex items-center gap-3 py-1.5 pl-3 pr-1 sm:gap-4">
        {items.length > 0 && (
          <>
            <span className="hidden shrink-0 text-sm font-bold text-gray-900 sm:inline">Recently viewed</span>
            <ul className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none]">
              {items.map((item) => (
                <li key={item.id} className="shrink-0">
                  <Link
                    href={`/product/${item.slug}`}
                    aria-label={item.name}
                    title={item.name}
                    className={`relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-gray-100 ${focusRing}`}
                  >
                    {item.image ? (
                      <Image src={item.image} alt="" fill sizes="44px" className="object-contain p-1" />
                    ) : (
                      <span aria-hidden="true" className="text-xs font-bold text-gray-500">{item.name.charAt(0)}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className={`flex shrink-0 items-center gap-1 ${items.length ? '' : 'flex-1 justify-end'}`}>
          <Link href="/wishlist" className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-gray-700 hover:text-[#b20202] ${focusRing}`}>
            <PiHeart aria-hidden="true" className="h-4 w-4" />
            {wishlistCount > 0 ? `${wishlistCount} saved` : 'Saved'}
          </Link>
          {compareCount > 0 && (
            <Link href="/compare" className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-gray-900 px-3 text-sm font-bold text-white hover:bg-gray-800 ${focusRing}`}>
              <PiScales aria-hidden="true" className="h-4 w-4" />
              Compare {compareCount}
            </Link>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="Hide this bar"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 ${focusRing}`}
          >
            <PiX aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
    </>
  );
}
