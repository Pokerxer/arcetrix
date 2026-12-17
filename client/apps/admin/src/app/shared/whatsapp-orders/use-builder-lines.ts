'use client';

// Builder line state + live server-priced preview (advisory).
// Use checkout stock and quantity-based pricing when a line changes.
// Order creation validates both again before reserving inventory.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import type { BuilderLine } from '@/services/whatsapp-order.service';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency-ngn';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
const PREVIEW_DEBOUNCE_MS = 350;

const fmtNgn = (n: number) =>
  new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode(), maximumFractionDigits: 0 }).format(n);

/** Per-item WhatsApp preview result, keyed by listing and size. */
interface CartValidateItem {
  subProductId?: string;
  sizeId?: string | null;
  status?: string; // 'ok' | 'price_changed' | 'quantity_reduced' | 'out_of_stock' | 'unavailable'
  currentPrice?: number | null;
  maxQuantity?: number | null;
}

const mapKey = (subProductId?: string, sizeId?: string | null) => `${subProductId ?? ''}|${sizeId ?? ''}`;

/** Product lines that actually reference a catalogue item — the only lines the
 *  preview validates (sections, notes and the empty "Add a product" row skip). */
const previewable = (lines: BuilderLine[]) =>
  lines.filter((l) => l.lineType === 'product' && l.subProductId && l.sizeId);

/** Preview signature — JSON of the product lines' [subProductId, sizeId, quantity]. */
const signatureOf = (lines: BuilderLine[]) =>
  JSON.stringify(previewable(lines).map((l) => [l.subProductId, l.sizeId ?? null, l.quantity]));

export function useBuilderLines(initial: BuilderLine[], token: string) {
  const [lines, setLines] = useState<BuilderLine[]>(initial);
  const [previewing, setPreviewing] = useState(false);
  /** Keys of product lines whose shown price is not server-confirmed: unpriced
   *  lines (unitPrice == null) plus lines the latest preview batch corrected. */
  const [stalePriceKeys, setStalePriceKeys] = useState<Set<string>>(() => new Set());

  // Latest lines for the response handler — merging onto the freshest snapshot
  // avoids clobbering edits (notes/descriptions) made while the request flew.
  const linesRef = useRef<BuilderLine[]>(lines);
  linesRef.current = lines;
  const seqRef = useRef(0);

  const addProductLine = useCallback(
    (l: Omit<BuilderLine, 'key' | 'lineType' | 'quantity'> & { quantity?: number }) => {
      setLines((prev) => [
        ...prev,
        { ...l, key: crypto.randomUUID(), lineType: 'product', quantity: l.quantity ?? 1 },
      ]);
    },
    [],
  );

  /** Fill the open product row before inserting new catalogue or scan lines. */
  const addLines = useCallback((ls: Array<Omit<BuilderLine, 'key'>>, replaceKey?: string) => {
    if (!ls.length) return;
    setLines((prev) => {
      const index = prev.findIndex(line => line.lineType === 'product' && (
        replaceKey ? line.key === replaceKey : !line.subProductId && !line.preserveQuotePrice
      ));
      const additions = ls.map((line) => ({ ...line, key: crypto.randomUUID() }));
      if (index === -1) return [...prev, ...additions];
      const blank = prev[index];
      additions[0] = {
        ...additions[0],
        key: blank.key,
        description: blank.description || additions[0].description,
        ...(replaceKey && {
          quantity: blank.quantity,
          unitPrice: blank.unitPrice,
          preserveQuotePrice: true,
          availableStock: undefined,
        }),
      };
      return [...prev.slice(0, index), ...additions, ...prev.slice(index + 1)];
    });
  }, []);

  const addSection = useCallback(() => {
    setLines((prev) => [...prev, { key: crypto.randomUUID(), lineType: 'section', quantity: 0 }]);
  }, []);

  const addNote = useCallback(() => {
    setLines((prev) => [...prev, { key: crypto.randomUUID(), lineType: 'note', quantity: 0 }]);
  }, []);

  const remove = useCallback((key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }, []);

  const update = useCallback((key: string, patch: Partial<BuilderLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }, []);

  const setQuantity = useCallback((key: string, q: number) => {
    setLines((prev) =>
      prev.map((l) => (l.key === key && l.lineType === 'product' ? { ...l, quantity: Math.max(1, q) } : l)),
    );
  }, []);

  /** Adopt validate results back onto the current lines, keyed by
   *  subProductId+sizeId. Side effects (toast/stale keys) run outside setLines. */
  const adopt = useCallback((results: CartValidateItem[]) => {
    const byKey = new Map(results.map((r) => [mapKey(r.subProductId, r.sizeId ?? null), r] as const));
    const priceUpdates: Array<{ name: string; price: number }> = [];
    const corrected = new Set<string>();

    const next = linesRef.current.map((l) => {
      if (l.lineType !== 'product' || !l.subProductId) return l;
      const v = byKey.get(mapKey(l.subProductId, l.sizeId ?? null));
      if (!v) return l;
      if (v.status === 'out_of_stock' || v.status === 'unavailable') {
        if (l.availableStock !== 0) {
          corrected.add(l.key);
          return { ...l, availableStock: 0 };
        }
        return l;
      }
      if (l.preserveQuotePrice) {
        return { ...l, availableStock: v.maxQuantity ?? l.availableStock, checkoutUnitPrice: v.currentPrice ?? undefined };
      }
      let nextL = l;
      if (
        typeof v.currentPrice === 'number' &&
        v.currentPrice > 0 &&
        nextL.unitPrice !== v.currentPrice
      ) {
        priceUpdates.push({
          name: [nextL.productName, nextL.sizeName].filter(Boolean).join(' · ') || 'Item',
          price: v.currentPrice,
        });
        nextL = { ...nextL, unitPrice: v.currentPrice };
        corrected.add(nextL.key);
      }
      if (typeof v.maxQuantity === 'number') {
        const quantity = Math.min(nextL.quantity, Math.max(1, v.maxQuantity));
        if (quantity !== nextL.quantity) corrected.add(nextL.key);
        if (quantity !== nextL.quantity || v.maxQuantity !== nextL.availableStock) {
          nextL = { ...nextL, quantity, availableStock: v.maxQuantity };
        }
      }
      return nextL;
    });

    if (priceUpdates.length > 0) {
      // At most one price toast per change batch.
      const f = priceUpdates[0];
      const more = priceUpdates.length - 1;
      toast.success(`Price updated: ${f.name} → ${fmtNgn(f.price)}${more > 0 ? ` (+${more} more)` : ''}`);
    }
    setLines(next);
    const stale = new Set<string>();
    for (const l of next) {
      if (l.lineType === 'product' && l.subProductId && (l.unitPrice == null || corrected.has(l.key))) {
        stale.add(l.key);
      }
    }
    setStalePriceKeys(stale);
  }, []);

  // ── Live preview: debounced on the quantity/line signature, seq-guarded ──
  const signature = useMemo(() => signatureOf(lines), [lines]);

  useEffect(() => {
    const items = previewable(lines).map((l) => ({
      subProductId: l.subProductId as string,
      sizeId: l.sizeId ?? null,
      quantity: l.quantity,
      price: l.unitPrice ?? null,
    }));
    if (items.length === 0 || !token) {
      setPreviewing(false);
      return;
    }
    const timer = setTimeout(async () => {
      const seq = ++seqRef.current;
      setPreviewing(true);
      try {
        const res = await fetch(`${API_URL}/api/whatsapp-orders/catalogue/validate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ items }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          data?: { items?: CartValidateItem[] };
        };
        if (seq !== seqRef.current || !body?.success) return;
        // The user edited lines/quantities while the request flew — a fresh
        // preview is already scheduled for the new signature; drop this one.
        if (signatureOf(linesRef.current) !== signature) return;
        adopt(body.data?.items || []);
      } catch {
        /* advisory preview — network failures leave the shown prices as-is */
      } finally {
        if (seq === seqRef.current) setPreviewing(false);
      }
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- signature drives re-runs; `lines` snapshot is captured per run
  }, [signature, adopt, token]);

  return {
    lines,
    setLines,
    addProductLine,
    addLines,
    addSection,
    addNote,
    remove,
    update,
    setQuantity,
    previewing,
    stalePriceKeys,
  } as const;
}

export default useBuilderLines;
