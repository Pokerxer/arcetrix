'use client';

// Till identity for pickup calls: the POS cashier token (protectPOS) and the
// active shop. Never falls back to the admin NextAuth token — pickup writes
// refuse admin/platform JWTs (D9).

import { useMemo } from 'react';
import { usePOSAuth, usePOSShopScope } from '@/app/shared/point-of-sale/store';

function jwtExpired(token: string | null | undefined): boolean {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split('.')[1] ?? '')) as {
      exp?: unknown;
    } | null;
    return (
      !payload ||
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 < Date.now()
    );
  } catch {
    return true;
  }
}

export function usePickupContext() {
  const { token, staff } = usePOSAuth();
  const { shopId } = usePOSShopScope();
  const valid = !jwtExpired(token);
  const staffName = staff?.posName || staff?.firstName || null;
  return useMemo(
    () => ({
      ctx: valid && token ? { token, shopId } : null,
      staffName,
      shopId,
    }),
    [valid, token, shopId, staffName]
  );
}

export type PickupCtx = { token: string; shopId: string };
