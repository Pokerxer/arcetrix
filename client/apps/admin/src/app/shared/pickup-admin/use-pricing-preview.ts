'use client';
// Debounced, abortable server preview for the A4 pricing drawer.
// The server computes every number; a stale response can never overwrite a
// newer one (each request aborts the previous and checks its own key).
import { useEffect, useRef, useState } from 'react';
import { pickupAdminApi } from './api';
import { describePickupError, isAbortError } from './errors';
import { termsKey } from './pricing-form';
import type { PricingPreview, PricingTerms } from './types';

export const PREVIEW_DEBOUNCE_MS = 400;

export function usePricingPreview(
  token: string,
  tenantId: string,
  shopId: string,
  variantKey: string | null,
  terms: PricingTerms | null
) {
  const [preview, setPreview] = useState<PricingPreview | null>(null);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = terms ? termsKey(terms) : null;
  const termsRef = useRef(terms);
  termsRef.current = terms;

  useEffect(() => {
    const current = termsRef.current;
    if (!variantKey || !key || !current) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      pickupAdminApi
        .previewPricing(
          token,
          tenantId,
          shopId,
          variantKey,
          current,
          controller.signal
        )
        .then((data) => {
          if (controller.signal.aborted) return;
          setPreview(data);
          setPreviewKey(key);
        })
        .catch((err) => {
          if (isAbortError(err) || controller.signal.aborted) return;
          setPreview(null);
          setPreviewKey(null);
          setError(describePickupError(err));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, PREVIEW_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, tenantId, shopId, variantKey, key]);

  // Only a preview for the exact current terms counts as fresh.
  const fresh = preview && previewKey === key ? preview : null;
  return { preview: fresh, stalePreview: preview, loading, error };
}
