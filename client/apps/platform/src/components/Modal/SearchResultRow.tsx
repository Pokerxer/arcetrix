'use client';

import React from 'react';
import Image from 'next/image';
import * as Icon from 'react-icons/pi';
import { motion } from 'framer-motion';
import type { ProductType } from '@/types/product.types';
import { isProductInStock } from '@/utils/productStock';
import SellerDistance from '@/components/Product/Card/SellerDistance';
import { searchPrice } from './search-price';

// ─── One search-result row ────────────────────────────────────────────────────
// Essentials first: image, name, bottle size, price, availability. Producer,
// cask and tasting-note detail belongs on the product page, not here.

const BRAND_TEXT = 'text-[#b20202]';

// ─── Accent folding ───────────────────────────────────────────────────────────
// Mirrors the server's folding (see semanticSearch.service). The API matches
// "medoc" against "Médoc", so without the same rule here the row comes back
// with nothing highlighted — the hit would look arbitrary.

const ACCENT_CLASSES: Record<string, string> = {
  a: '[aàáâãäåāăą]',
  c: '[cçćĉċč]',
  e: '[eèéêëēĕėęě]',
  i: '[iìíîïĩīĭįı]',
  n: '[nñńņňŉ]',
  o: '[oòóôõöøōŏő]',
  s: '[sśŝşš]',
  u: '[uùúûüũūŭůűų]',
  y: '[yýÿŷ]',
  z: '[zźżž]',
};

// Latin letters incl. the Latin-1 Supplement and Extended-A/B blocks, where
// every accented character in the catalogue lives. Written as explicit ranges
// rather than \p{L} — the build targets ES5, which has no unicode escapes.
const LATIN_LETTER = /[A-Za-zÀ-ɏ]/g;
const COMBINING_MARK = /[̀-ͯ]/g;

function foldChar(ch: string): string {
  const base = ch.normalize('NFD').replace(COMBINING_MARK, '').toLowerCase();
  return base.length === 1 ? base : ch.toLowerCase();
}

/**
 * Lowercase and strip accents ONE CHARACTER AT A TIME, so the result is the
 * same length as the input — indices stay valid across folded copies.
 */
function foldText(s: string): string {
  return s.replace(LATIN_LETTER, foldChar);
}

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** An accent-insensitive, regex-safe pattern for one term. */
function toPattern(term: string): string {
  return escapeRe(term).replace(LATIN_LETTER, (ch) => ACCENT_CLASSES[foldChar(ch)] ?? ch);
}

/**
 * The terms worth highlighting: the whole query plus each word of 3+ letters,
 * longest first so the alternation prefers the fullest match ("red wine" over
 * "wine"). Short words are dropped — highlighting every "de" in a French
 * appellation is noise, not signal.
 */
function queryTerms(query: string): string[] {
  const q = foldText(query.trim());
  if (!q) return [];
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  return Array.from(new Set([q, ...words])).sort((a, b) => b.length - a.length);
}

function Highlight({ text, query }: { text: string; query: string }) {
  const terms = queryTerms(query);
  if (!terms.length) return <>{text}</>;

  const re = new RegExp(`(${terms.map(toPattern).join('|')})`, 'gi');
  const parts = text.split(re);
  const termSet = new Set(terms);

  return (
    <>
      {parts.map((p, i) =>
        p && termSet.has(foldText(p))
          ? <mark key={i} className="bg-[#b20202]/15 text-[#b20202] rounded-sm not-italic font-semibold">{p}</mark>
          : p,
      )}
    </>
  );
}

// ─── Row data helpers ─────────────────────────────────────────────────────────

function getProductImage(product: ProductType): string {
  if (product.primaryImage?.url) return product.primaryImage.url;
  const imgs = product.thumbImage ?? product.images ?? [];
  const first = imgs[0];
  if (!first) return '/images/product/1000x1000.png';
  return typeof first === 'string' ? first : first.url ?? '/images/product/1000x1000.png';
}

function formatNGN(n: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);
}

function formatVolumeMl(ml?: number): string | null {
  if (!ml || ml <= 0) return null;
  if (ml >= 1000) {
    const litres = ml / 1000;
    return `${litres % 1 === 0 ? litres : litres.toFixed(1)} L`;
  }
  return `${ml} ml`;
}

/** Bottle size for the row — see searchPrice: the size the ADVERTISED price
 *  belongs to (cheapest purchasable variant), not the first listed size, which
 *  can be the largest bottle while the price is the smallest (audit 2026-12-04). */
export function getBottleSize(product: ProductType): string | null {
  const volume = formatVolumeMl(product.volumeMl ?? product.sizes?.[0]?.volumeMl);
  if (volume) return volume;
  const labelled = product.sizes?.[0]?.displayName
    ?? product.sizes?.[0]?.size
    ?? product.availableAt?.[0]?.sizes?.[0]?.size
    ?? '';
  const text = labelled.trim();
  return text ? text.replace(/^(\d+)\s*ml$/i, '$1 ml') : null;
}

/** Availability pill: the state a shopper acts on, at a glance. */
function StockBadge({ inStock, stock }: { inStock: boolean; stock: number }) {
  if (!inStock) {
    return (
      <span className="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded-full border border-gray-200 font-medium whitespace-nowrap">
        Out of stock
      </span>
    );
  }
  if (stock > 0 && stock <= 10) {
    return (
      <span className="text-[10px] px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded-full border border-amber-200 font-medium whitespace-nowrap">
        {stock} left
      </span>
    );
  }
  return (
    <span className="text-[10px] px-1.5 py-0.5 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200 font-medium whitespace-nowrap">
      In stock
    </span>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

interface SearchResultRowProps {
  product: ProductType;
  query: string;
  selected: boolean;
  /** DOM id for the listbox aria-activedescendant wiring. */
  htmlId: string;
  /** Opens this exact product; the dialog owner closes itself. */
  onOpen: (product: ProductType) => void;
}

export default function SearchResultRow({ product, query, selected, htmlId, onOpen }: SearchResultRowProps) {
  // searchPrice binds the price to its bottle: the cheapest purchasable variant
  // ("From ₦8,200 · 20cl"), so the row never pairs one bottle's label with
  // another bottle's price (audit 2026-12-04). The old first-size fallback
  // below only fires when the payload has no priced variants at all.
  const { price, original, sizeLabel, isFrom } = searchPrice(product);
  const inStock = isProductInStock(product);
  const stock   = product.availability?.totalStock ?? 0;
  const size    = sizeLabel ?? getBottleSize(product);
  const rating  = product.stats?.averageRating ?? 0;

  return (
    <motion.div
      id={htmlId}
      data-sel={selected}
      whileHover={{ scale: 1.005 }}
      onClick={() => onOpen(product)}
      className={`flex gap-3 p-3 rounded-xl cursor-pointer border-2 transition-all ${selected ? 'bg-[#b20202]/8 border-[#b20202]' : 'border-transparent hover:bg-gray-50 hover:border-gray-100'}`}
      role="option"
      aria-selected={selected}
    >
      {/* Image */}
      <div className="relative w-16 h-16 md:w-[72px] md:h-[72px] rounded-lg overflow-hidden bg-gray-100 shrink-0">
        <Image src={getProductImage(product)} alt={product.name} fill sizes="72px" className="object-cover" />
        {original && (
          <span className="absolute top-0.5 left-0.5 px-1 py-[1px] bg-[#b20202] text-white text-[9px] font-bold rounded leading-tight">
            SALE
          </span>
        )}
        {!inStock && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <span className="text-white text-[9px] font-bold text-center px-1 leading-tight">Out of Stock</span>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm text-gray-900 truncate">
          <Highlight text={product.name} query={query} />
        </p>
        {(product.category || product.brand) && (
          <p className="text-[11px] text-gray-400 mt-0.5 truncate">
            {product.category && <Highlight text={product.category.name} query={query} />}
            {product.category && product.brand && ' · '}
            {product.brand && <Highlight text={product.brand.name} query={query} />}
          </p>
        )}

        <SellerDistance product={product} />

        {/* Size · price · availability — the essentials the shopper decides on.
            "From" prefixes the lowest purchasable variant price when variants
            differ, so the number and the bottle always describe each other. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1">
          {size && <span className="text-[11px] text-gray-500 font-medium">{size}</span>}
          <span className={`font-bold text-sm ${BRAND_TEXT}`}>{isFrom ? 'From ' : ''}{formatNGN(price)}</span>
          {original && (
            <span className="text-xs text-gray-400 line-through">{formatNGN(original)}</span>
          )}
          <StockBadge inStock={inStock} stock={stock} />
          {rating > 0 && (
            <span className="flex items-center gap-1 ml-auto">
              <Icon.PiStarFill size={10} className="text-amber-400" />
              <span className="text-[11px] text-gray-500">{rating.toFixed(1)}</span>
            </span>
          )}
        </div>
      </div>

      {selected && <Icon.PiArrowRight size={16} className={`shrink-0 self-center ${BRAND_TEXT}`} />}
    </motion.div>
  );
}
