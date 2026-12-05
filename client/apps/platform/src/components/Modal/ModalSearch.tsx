'use client';

import React, { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import * as Icon from 'react-icons/pi';
import { motion, AnimatePresence } from 'framer-motion';
import { useModalSearchContext, useModalSearchUIContext } from '@/context/ModalSearchContext';
import { ProductType } from '@/types/product.types';
import { useShoppingLocation } from '@/context/ShoppingLocationContext';
import NearbyResultsStatus from '@/components/ShoppingLocation/NearbyResultsStatus';
import SearchSuggestions from './SearchSuggestions';
import SearchResultRow from './SearchResultRow';
import { BRAND } from './search-brand';
import { searchPrice } from './search-price';

// ─── Types ────────────────────────────────────────────────────────────────────

type Product = ProductType;

// ─── Static data ──────────────────────────────────────────────────────────────

const QUICK_ACTIONS = [
  {
    label: 'On Sale',
    icon: Icon.PiTag,
    href: '/deals',
    gradient: 'from-red-500 to-red-700',
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-100',
    iconColor: 'text-red-600',
  },
  {
    label: 'New Arrivals',
    icon: Icon.PiSparkle,
    href: '/shop?sort=newest',
    gradient: 'from-emerald-500 to-teal-600',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-100',
    iconColor: 'text-emerald-600',
  },
  {
    label: 'Bestsellers',
    icon: Icon.PiTrendUp,
    href: '/shop?sort=popular',
    gradient: 'from-orange-500 to-amber-600',
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    border: 'border-orange-100',
    iconColor: 'text-orange-600',
  },
  {
    label: 'Top Rated',
    icon: Icon.PiStarFill,
    href: '/shop?minRating=4',
    gradient: 'from-yellow-400 to-amber-500',
    bg: 'bg-yellow-50',
    text: 'text-yellow-700',
    border: 'border-yellow-100',
    iconColor: 'text-yellow-600',
  },
];

const CATEGORIES = [
  { name: 'Whiskey',    emoji: '🥃', slug: 'whiskey',   color: 'bg-amber-50   border-amber-200',  text: 'text-amber-800'  },
  { name: 'Wine',       emoji: '🍷', slug: 'wine',      color: 'bg-rose-50    border-rose-200',   text: 'text-rose-800'   },
  { name: 'Beer',       emoji: '🍺', slug: 'beer',      color: 'bg-yellow-50  border-yellow-200', text: 'text-yellow-800' },
  { name: 'Champagne',  emoji: '🍾', slug: 'champagne', color: 'bg-amber-50   border-amber-200',  text: 'text-amber-800'  },
  { name: 'Vodka',      emoji: '🫗', slug: 'vodka',     color: 'bg-sky-50     border-sky-200',    text: 'text-sky-800'    },
  { name: 'Gin',        emoji: '🍸', slug: 'gin',       color: 'bg-teal-50    border-teal-200',   text: 'text-teal-800'   },
  { name: 'Rum',        emoji: '🌴', slug: 'rum',       color: 'bg-orange-50  border-orange-200', text: 'text-orange-800' },
  { name: 'Spirits',    emoji: '✨', slug: 'spirit',    color: 'bg-purple-50  border-purple-200', text: 'text-purple-800' },
];

// ─── Small helpers ────────────────────────────────────────────────────────────

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60)   return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

// ─── Main component ───────────────────────────────────────────────────────────

const ModalSearch: React.FC = () => {
  const router    = useRouter();
  const inputRef  = useRef<HTMLInputElement>(null);
  const listRef   = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [selectedIdx,   setSelectedIdx]   = useState(-1);
  const [isListening,   setIsListening]   = useState(false);

  const { isModalOpen, closeModalSearch, openModalSearch } = useModalSearchUIContext();
  const {
    searchQuery, setSearchQuery,
    searchResults, isSearching, searchError,
    recentSearches, removeRecentSearch, clearRecentSearches,
    popularSearches, performSearch, suggestions, isLoadingSuggestions, fetchSuggestions, hasMore, loadMoreResults,
  } = useModalSearchContext();

  const { location } = useShoppingLocation();
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittedTerm = useRef('');

  // Mirror for the popstate handler below — it must read "is the dialog open"
  // without re-subscribing to state (see the Back-restore effect).
  const isModalOpenRef = useRef(false);
  useEffect(() => { isModalOpenRef.current = isModalOpen; }, [isModalOpen]);

  // ── Derived ────────────────────────────────────────────────────────────────
  const products  = useMemo(() => searchResults?.products ?? [], [searchResults]);
  const hasResults = products.length > 0;
  const showDefault = !searchQuery.trim() && !isSearching;
  const showNoResults = !hasResults && !isSearching && !searchError && searchQuery.trim().length > 0;

  // ── Debounced search ───────────────────────────────────────────────────────
  useEffect(() => {
    const q = searchQuery.trim();
    if (!isModalOpen) return;
    fetchSuggestions(q);
    if (!q) return;
    const submitted = submittedTerm.current === q;
    submittedTerm.current = '';
    searchTimer.current = setTimeout(() => performSearch(q, 1, submitted), submitted ? 0 : 250);
    return () => { if (searchTimer.current) clearTimeout(searchTimer.current); };
  }, [searchQuery, performSearch, fetchSuggestions, isModalOpen]);
  useEffect(() => { setSelectedIdx(-1); }, [searchQuery, searchResults]);

  // ── Focus on open ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (isModalOpen) {
      const before = document.activeElement as HTMLElement | null;
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      setSelectedIdx(-1);
      return () => { clearTimeout(timer); before?.focus(); };
    }
  }, [isModalOpen]);

  // ── Back restores the search dialog ────────────────────────────────────────
  // goProduct writes the live query onto the current history entry as ?q=, so
  // browser Back from a product re-enters a URL that carries it. popstate then
  // reopens the dialog with that query — results return from the in-memory
  // cache. Deliberately NOT subscribed to isModalOpen state: reading the ref
  // keeps the listener from re-firing right after goProduct closes the dialog
  // with the marker still fresh in the URL.
  useEffect(() => {
    const restore = () => {
      if (isModalOpenRef.current) return;
      const q = new URLSearchParams(window.location.search).get('q')?.trim();
      if (!q) return;
      setSearchQuery(q);
      openModalSearch();
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [setSearchQuery, openModalSearch]);

  /**
   * The Back marker: the live modal query written onto the CURRENT history
   * entry just before the product page is pushed. Skipped when the current
   * page already shows these results itself (?search= on /shop and
   * /search-result views) — Back then lands on visible results with the
   * query in the URL, and the dialog would only cover them.
   */
  const writeBackMarker = useCallback((query: string) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('search') === query) return;
    url.searchParams.set('q', query);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  /** Tapping a result: close the dialog immediately, then open the exact
   *  product. One interaction, both pointer and keyboard paths. When variants
   *  differ in price the row advertised the cheapest bottle, so the deep link
   *  carries ?size= and the product page opens preselected on that bottle —
   *  the clicked price is the price the page shows (audit 2026-12-04). */
  const goProduct = useCallback((p: Product) => {
    const slug = p.slug || p._id || p.id;
    if (!slug) return;
    closeModalSearch();
    const q = searchQuery.trim();
    if (q) writeBackMarker(q);
    const { sizeId, isFrom } = searchPrice(p);
    const query = isFrom && sizeId ? `?size=${encodeURIComponent(sizeId)}` : '';
    router.push(`/product/${slug}${query}`);
  }, [router, closeModalSearch, searchQuery, writeBackMarker]);

  /** Close without navigating (Escape, overlay, close button). Drop the Back
   *  marker so a later Back never resurrects the dialog unexpectedly. */
  const dismiss = useCallback(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('q=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
    closeModalSearch();
  }, [closeModalSearch]);

  // ── Keyboard navigation ────────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!isModalOpen) return;
      const len = products.length;
      if (e.key === 'Escape')     { dismiss(); return; }
      if (e.key === 'Tab') {
        const controls = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href], [tabindex="0"]') || []);
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
        return;
      }
      if (e.target !== inputRef.current || e.isComposing) return;
      if (!len && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) return;
      if (e.key === 'ArrowDown')  { e.preventDefault(); setSelectedIdx(p => (p + 1) % len); scrollSel(); }
      if (e.key === 'ArrowUp')    { e.preventDefault(); setSelectedIdx(p => p <= 0 ? len - 1 : p - 1); scrollSel(); }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (searchTimer.current) clearTimeout(searchTimer.current);
        if (selectedIdx >= 0 && products[selectedIdx]) goProduct(products[selectedIdx]);
        else if (searchQuery.trim()) performSearch(undefined, 1, true);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isModalOpen, products, selectedIdx, searchQuery, performSearch, goProduct, dismiss]);

  function scrollSel() {
    setTimeout(() => {
      listRef.current?.querySelector('[data-sel="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  }

  // ── Actions ────────────────────────────────────────────────────────────────
  const submitTerm = (term: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (term === searchQuery) void performSearch(term, 1, true);
    else {
      submittedTerm.current = term.trim();
      setSearchQuery(term);
    }
  };

  const startVoice = useCallback(() => {
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'en-US';
    rec.onstart = () => setIsListening(true);
    rec.onend   = () => setIsListening(false);
    rec.onerror = () => setIsListening(false);
    rec.onresult = (ev: any) => {
      const t = ev.results[0][0].transcript;
      setSearchQuery(t);

    };
    rec.start();
  }, [setSearchQuery]);

  const goAndClose = (href: string) => { router.push(href); dismiss(); };

  if (!isModalOpen) return null;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <AnimatePresence>
      <motion.div
        key="overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-[9999] flex items-start justify-center pt-10 md:pt-16 px-3 md:px-4"
        onClick={(e) => { if (e.target === e.currentTarget) dismiss(); }}
      >
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/65 backdrop-blur-[3px]" />

        {/* Panel */}
        <motion.div
          key="panel" ref={panelRef}
          role="dialog" aria-modal="true" aria-label="Search drinks"
          initial={{ opacity: 0, y: -16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] flex flex-col ring-1 ring-black/5"
        >
          {/* ── Top bar with brand stripe / loading progress ── */}
          <div className="relative h-[3px] overflow-hidden">
            {/* Static brand stripe — always visible */}
            <div className="absolute inset-0 bg-gradient-to-r from-[#b20202] via-[#ff3232] to-[#b20202] opacity-40" />
            {/* Animated sweep when searching */}
            <AnimatePresence>
              {isSearching && (
                <motion.div
                  key="search-bar"
                  className="absolute inset-y-0 left-0"
                  style={{ width: '35%', background: 'linear-gradient(to right, #b20202, #ff3232)' }}
                  animate={{ x: ['-35%', '320%'] }}
                  transition={{ duration: 0.9, ease: 'easeInOut', repeat: Infinity }}
                />
              )}
            </AnimatePresence>
          </div>

          {/* ── Search input ── */}
          <div className="px-4 md:px-5 pt-4 pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2">

              {/* Mic button — left side */}
              {typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) && (
                <button
                  onClick={startVoice}
                  title={isListening ? 'Listening…' : 'Voice search'}
                  className={`flex-shrink-0 w-11 h-11 md:w-12 md:h-12 rounded-xl flex items-center justify-center transition-all ${
                    isListening
                      ? 'bg-red-100 text-[#b20202] ring-2 ring-[#b20202]/30 animate-pulse'
                      : 'bg-gray-100 text-gray-400 hover:bg-[#b20202]/8 hover:text-[#b20202]'
                  }`}
                >
                  {isListening ? <Icon.PiMicrophoneFill size={20} /> : <Icon.PiMicrophone size={20} />}
                </button>
              )}

              {/* Input wrapper */}
              <div className="relative flex-1">
                <Icon.PiMagnifyingGlass
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  size={18}
                />
                <input
                  ref={inputRef}
                  type="search"
                  role="combobox" aria-autocomplete="list" aria-controls="search-product-options"
                  aria-expanded={hasResults && !isSearching}
                  aria-activedescendant={selectedIdx >= 0 && selectedIdx < products.length ? `search-product-${selectedIdx}` : undefined}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name, brand, country, region, appellation…"
                  aria-label="Search products by name, brand, country, region, appellation or tasting notes"
                  className={`w-full h-11 md:h-12 pl-10 pr-10 bg-gray-50 border-2 border-gray-200 ${BRAND.ring} rounded-xl text-sm md:text-base outline-none transition-all placeholder:text-gray-400 focus:bg-white`}
                />
                {/* Spinner / Clear — inside input right */}
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center">
                  {isSearching ? (
                    <div className="w-5 h-5 rounded-full border-[2.5px] border-gray-200 border-t-[#b20202] animate-spin" />
                  ) : searchQuery ? (
                    <button
                      onClick={() => { setSearchQuery(''); setSelectedIdx(-1); }}
                      className="w-5 h-5 flex items-center justify-center rounded-full bg-gray-300 hover:bg-gray-400 transition-colors"
                      aria-label="Clear search"
                    >
                      <Icon.PiX size={10} className="text-gray-700" />
                    </button>
                  ) : null}
                </div>
              </div>

            </div>

            <SearchSuggestions suggestions={suggestions} loading={isLoadingSuggestions} onSelect={setSearchQuery} />
            <NearbyResultsStatus location={location} loading={isSearching} />
            {/* Result count strip */}
            {(hasResults || (isSearching && searchResults)) && (
              <div className="flex items-center justify-between mt-2.5">
                <span className="text-xs text-gray-500 flex items-center gap-1.5">
                  {isSearching ? (
                    <>
                      <span className="w-3.5 h-3.5 rounded-full border-2 border-gray-200 border-t-[#b20202] animate-spin inline-block" />
                      <span className="text-gray-400">Searching…</span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-gray-800">{searchResults!.total}</span>
                      {' '}product{searchResults!.total !== 1 ? 's' : ''} found
                      {searchResults!.totalPages > 1 && (
                        <span className="text-gray-400 ml-1">· page {searchResults!.page}/{searchResults!.totalPages}</span>
                      )}
                    </>
                  )}
                </span>
                {!isSearching && (
                  <button
                    onClick={() => goAndClose(`/search-result?query=${encodeURIComponent(searchQuery)}`)}
                    className={`flex items-center gap-1 text-xs font-semibold ${BRAND.text} ${BRAND.textHover} transition-colors`}
                  >
                    View all <Icon.PiArrowRight size={12} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* ── Scrollable body ── */}
          <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain" id="search-results">
            <AnimatePresence mode="wait">

              {/* ─ Results ─ */}
              {hasResults && !isSearching && (
                <motion.div
                  key="results"
                  {...fade}
                  id="search-product-options" role="listbox" aria-label="Matching drinks"
                  className="p-4 md:p-5 space-y-2 relative"
                >
                  {products.map((product, idx) => (
                    <SearchResultRow
                      key={product._id || product.id || `row-${idx}`}
                      htmlId={`search-product-${idx}`}
                      product={product}
                      query={searchQuery}
                      selected={idx === selectedIdx}
                      onOpen={goProduct}
                    />
                  ))}

                  {hasMore && <button disabled={isSearching} onClick={() => void loadMoreResults()}
                    className="w-full rounded-xl border border-zinc-200 py-3 text-sm font-semibold text-[#b20202] hover:bg-red-50">Load more drinks</button>}
                  <p className="pt-1 text-center text-[11px] text-gray-300">
                    <kbd className="px-1 py-0.5 bg-gray-100 rounded text-[10px]">↑↓</kbd> navigate &nbsp;
                    <kbd className="px-1 py-0.5 bg-gray-100 rounded text-[10px]">↵</kbd> open
                  </p>
                </motion.div>
              )}

              {/* ─ Loading skeletons ─ */}
              {isSearching && (
                <motion.div key="loading" {...fade} className="p-4 md:p-5 space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex gap-3 p-3 rounded-xl">
                      <div className="w-16 h-16 rounded-lg bg-gray-100 animate-pulse shrink-0" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-3.5 bg-gray-100 rounded-full w-3/4 animate-pulse" />
                        <div className="h-2.5 bg-gray-100 rounded-full w-1/2 animate-pulse" />
                        <div className="h-3 bg-gray-100 rounded-full w-1/4 animate-pulse" />
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}

              {/* ─ Error ─ */}
              {searchError && (
                <motion.div key="error" {...fade} role="alert" className="py-12 px-6 text-center">
                  <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-red-50 flex items-center justify-center">
                    <Icon.PiWarning size={28} className="text-red-400" />
                  </div>
                  <p className="text-sm text-gray-600 font-medium mb-4">{searchError}</p>
                  <button onClick={() => hasResults ? loadMoreResults() : performSearch()} className={`px-5 py-2 ${BRAND.bg} text-white rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity`}>
                    Try Again
                  </button>
                </motion.div>
              )}

              {/* ─ No results ─ */}
              {showNoResults && !searchError && (
                <motion.div key="no-results" {...fade} className="py-10 px-6 text-center">
                  <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-gray-100 flex items-center justify-center">
                    <Icon.PiMagnifyingGlass size={30} className="text-gray-300" />
                  </div>
                  <p className="font-semibold text-gray-700 mb-1">No results for &ldquo;{searchQuery}&rdquo;</p>
                  <p className="text-xs text-gray-400 mb-5">
                    You can search by country, region, appellation, producer or tasting notes — try one of these
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {['France', 'Bordeaux', 'Speyside', 'Single Malt', 'Smoky'].map((t) => (
                      <button key={t} onClick={() => submitTerm(t)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium bg-gray-100 hover:${BRAND.bg} hover:text-white transition-all`}>
                        {t}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* ─ Default (empty query) ─ */}
              {showDefault && (
                <motion.div key="default" {...fade} className="p-4 md:p-5 space-y-5">

                  {/* Quick Actions */}
                  <section>
                    <SectionTitle>Quick Actions</SectionTitle>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      {QUICK_ACTIONS.map((a) => (
                        <button
                          key={a.label}
                          onClick={() => goAndClose(a.href)}
                          className={`group flex flex-col items-center gap-1.5 p-3 md:p-3.5 rounded-xl border ${a.border} ${a.bg} hover:shadow-sm transition-all hover:-translate-y-0.5`}
                        >
                          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${a.gradient} flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform`}>
                            <a.icon size={18} className="text-white" />
                          </div>
                          <span className={`text-xs font-semibold ${a.text}`}>{a.label}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Recent Searches */}
                  {recentSearches.length > 0 && (
                    <section>
                      <div className="flex items-center justify-between mb-2.5">
                        <SectionTitle inline>Recent</SectionTitle>
                        <button onClick={clearRecentSearches} className="text-[11px] text-gray-400 hover:text-red-500 transition-colors">
                          Clear all
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.slice(0, 6).map((s) => (
                          <button
                            key={s.query}
                            onClick={() => submitTerm(s.query)}
                            className="group flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 bg-gray-100 hover:bg-[#b20202]/8 rounded-full text-xs text-gray-700 hover:text-[#b20202] transition-all"
                          >
                            <Icon.PiClock size={11} className="text-gray-400 group-hover:text-[#b20202]/60 shrink-0" />
                            <span className="max-w-[90px] truncate">{s.query}</span>
                            <span className="text-[10px] text-gray-400 hidden md:inline shrink-0">{timeAgo(s.timestamp)}</span>
                            <span
                              onClick={(e) => { e.stopPropagation(); removeRecentSearch(s.query); }}
                              className="w-4 h-4 flex items-center justify-center rounded-full opacity-0 group-hover:opacity-100 hover:bg-gray-300 transition-all ml-0.5"
                            >
                              <Icon.PiX size={9} className="text-gray-500" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Categories */}
                  <section>
                    <SectionTitle>Browse Categories</SectionTitle>
                    <div className="grid grid-cols-4 gap-2">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat.slug}
                          onClick={() => goAndClose(`/shop?category=${cat.slug}`)}
                          className={`flex flex-col items-center gap-1.5 p-2.5 md:p-3 rounded-xl border ${cat.color} hover:shadow-md hover:-translate-y-0.5 transition-all group`}
                        >
                          <span className="text-2xl md:text-3xl leading-none group-hover:scale-110 transition-transform">
                            {cat.emoji}
                          </span>
                          <span className={`text-[10px] md:text-xs font-semibold ${cat.text} text-center leading-tight`}>
                            {cat.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Popular Searches */}
                  <section>
                    <div className="flex items-center gap-1.5 mb-2.5">
                      <SectionTitle inline>Trending Searches</SectionTitle>
                      <Icon.PiFire size={14} className="text-[#b20202] mb-[1px]" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {popularSearches.map((term, i) => (
                        <button
                          key={term}
                          onClick={() => submitTerm(term)}
                          className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-200 bg-white hover:border-[#b20202] hover:bg-[#b20202]/5 transition-all text-xs font-medium text-gray-600 hover:text-[#b20202]"
                        >
                          <span className="w-4 h-4 rounded-full bg-gray-100 group-hover:bg-[#b20202]/10 flex items-center justify-center text-[10px] font-bold text-gray-400 group-hover:text-[#b20202] transition-colors shrink-0">
                            {i + 1}
                          </span>
                          {term}
                        </button>
                      ))}
                    </div>
                  </section>

                </motion.div>
              )}

            </AnimatePresence>
          </div>

          {/* ── Footer ── */}
          <div className="flex items-center justify-between px-4 md:px-5 py-3 bg-gray-50/80 border-t border-gray-100">
            <button onClick={dismiss} className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600 transition-colors">
              <Icon.PiXBold size={13} />
              <span className="hidden md:inline">Close</span>
              <kbd className="hidden md:inline px-1 py-0.5 bg-gray-200 rounded text-[10px] ml-1">ESC</kbd>
            </button>
            <div className="hidden md:flex items-center gap-3 text-[11px] text-gray-400">
              <span><kbd className="px-1.5 py-0.5 bg-gray-200 rounded font-mono">↑↓</kbd> navigate</span>
              <span><kbd className="px-1.5 py-0.5 bg-gray-200 rounded font-mono">↵</kbd> open</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-gray-400">
              <span className="hidden md:inline">Powered by</span>
              <span className="font-bold text-[#b20202]">DrinksHarbour</span>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

// ─── Micro components ─────────────────────────────────────────────────────────

const fade = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit:    { opacity: 0, y: -6 },
  transition: { duration: 0.15 },
};

function SectionTitle({ children, inline }: { children: React.ReactNode; inline?: boolean }) {
  return (
    <h3 className={`text-[10px] md:text-[11px] font-bold uppercase tracking-widest text-gray-400 ${inline ? '' : 'mb-2.5'}`}>
      {children}
    </h3>
  );
}

export default ModalSearch;
