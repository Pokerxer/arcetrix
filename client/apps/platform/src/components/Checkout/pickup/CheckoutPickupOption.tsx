'use client';

/**
 * C1 — "Reserve & inspect at a branch" (Inspect & Pay at Pickup).
 *
 * Self-contained so checkout delivery behaviour is untouched: it reads the
 * cart itself, renders NOTHING when the flag is off, while eligibility is
 * loading, on any error, or when no branch qualifies for the whole basket.
 * Reserving creates a reservation only — no payment, no normal order; the
 * customer pays at the till by a DrinksHarbour QR/link.
 */
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PiStorefrontBold, PiCheckCircleBold, PiMapPinBold, PiClockBold } from 'react-icons/pi';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import { useTenant } from '@/context/TenantContext';
import { pickupApi, PickupApiError } from './pickupApi';
import {
  branchKey, cartToEligibilityItems, eligibilityKey, errorCopy, formatMinor,
  isPickupEnabled, selectableBranches, type EligibilityResult,
} from './pickupLogic';

const DEBOUNCE_MS = 400;

export default function CheckoutPickupOption() {
  if (!isPickupEnabled()) return null;
  return <PickupOptionInner />;
}

function PickupOptionInner() {
  const router = useRouter();
  const { cartState, cartStatus } = useCart();
  const { isAuthenticated } = useAuth();
  const { tenant } = useTenant();

  const items = useMemo(() => cartToEligibilityItems(cartState.cartArray), [cartState.cartArray]);
  const key = eligibilityKey(items);
  const [result, setResult] = useState<{ key: string; data: EligibilityResult } | null>(null);
  const [chosen, setChosen] = useState<string>('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cartStatus !== 'loaded' || !items || !key) { setResult(null); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      pickupApi.eligibility(items, controller.signal)
        .then((data) => { if (!controller.signal.aborted) setResult({ key, data }); })
        .catch(() => { if (!controller.signal.aborted) setResult(null); });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); controller.abort(); };
    // `key` captures every field of `items` that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, cartStatus]);

  // A stale answer (basket changed since) is never shown.
  const branches = useMemo(
    () => (result && result.key === key ? selectableBranches(result.data, tenant?._id ?? null) : []),
    [result, key, tenant?._id],
  );

  useEffect(() => {
    if (!branches.length) { setChosen(''); return; }
    if (!branches.some((b) => branchKey(b) === chosen)) setChosen(branchKey(branches[0]));
  }, [branches, chosen]);

  if (!items || !branches.length) return null;
  const branch = branches.find((b) => branchKey(b) === chosen) ?? branches[0];

  const reserve = async () => {
    if (busy || !items) return;
    setBusy(true); setError(null);
    try {
      const reservation = await pickupApi.reserve({ tenantId: branch.tenantId, shopId: branch.shopId, items });
      router.push(`/my-account/pickup/${encodeURIComponent(reservation.id)}`);
    } catch (e) {
      const err = e as PickupApiError;
      setError(errorCopy(err.code, err.message));
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden" data-testid="pickup-option">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`w-full flex items-start gap-2.5 px-5 py-4 text-left transition-all ${open ? 'bg-red-50/60' : 'hover:bg-gray-50'}`}
      >
        <PiStorefrontBold size={18} className={open ? 'text-red-600 mt-0.5 flex-shrink-0' : 'text-gray-500 mt-0.5 flex-shrink-0'} />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-gray-900">Or reserve &amp; inspect at a branch</span>
          <span className="block text-xs text-gray-500 mt-0.5">
            See the bottle before you pay. Nothing to pay now — pay in store by DrinksHarbour QR or link.
          </span>
        </span>
        {open && <PiCheckCircleBold size={16} className="text-red-600 mt-0.5 flex-shrink-0" />}
      </button>

      {open && (
        <div className="px-5 pb-5 space-y-3">
          <fieldset className="space-y-2">
            <legend className="sr-only">Choose a branch</legend>
            {branches.map((b) => {
              const k = branchKey(b);
              const selected = k === branchKey(branch);
              return (
                <label
                  key={k}
                  className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 cursor-pointer transition-all ${selected ? 'border-red-400 bg-red-50/60' : 'border-gray-200 bg-white hover:border-gray-300'}`}
                >
                  <input type="radio" name="pickup-branch" className="mt-1 accent-red-600" checked={selected} onChange={() => setChosen(k)} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-gray-900">{b.tenantName} — {b.name}</span>
                    {b.address && <span className="flex items-center gap-1 text-xs text-gray-600 mt-0.5"><PiMapPinBold size={12} /> {b.address}</span>}
                    {b.hours && <span className="flex items-center gap-1 text-xs text-gray-500 mt-0.5"><PiClockBold size={12} /> {b.hours}</span>}
                  </span>
                  <span className="text-sm font-black text-gray-900 whitespace-nowrap">{formatMinor(b.totalMinor)}</span>
                </label>
              );
            })}
          </fieldset>

          <div className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm">
            <p className="font-bold text-gray-900">Nothing to pay now.</p>
            <p className="text-gray-700 mt-0.5">Pickup total {formatMinor(branch.totalMinor)} — pay in store after you inspect.</p>
            <p className="text-xs text-gray-500 mt-1">Your items are held once the shop confirms. You can cancel free of charge before paying.</p>
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          {isAuthenticated ? (
            <button
              type="button"
              onClick={reserve}
              disabled={busy}
              className="w-full rounded-xl bg-[#b20202] px-4 py-3 text-sm font-black text-white hover:bg-red-800 disabled:opacity-50"
            >
              {busy ? 'Reserving…' : 'Reserve for pickup'}
            </button>
          ) : (
            <Link
              href="/login?redirect=%2Fcheckout"
              className="block w-full rounded-xl bg-[#b20202] px-4 py-3 text-center text-sm font-black text-white hover:bg-red-800"
            >
              Sign in to reserve for pickup
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
