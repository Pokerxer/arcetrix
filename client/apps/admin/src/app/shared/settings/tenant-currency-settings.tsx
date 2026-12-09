'use client';

/**
 * Settings → General → Currency. One choice drives every amount in Core
 * (lib/currency.ts). Saving relabels — it never converts stored amounts — so the
 * confirm step says so before anything is written. A full reload after saving
 * re-renders every page, including module-level labels, in the new currency.
 */
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import { PiCurrencyCircleDollar, PiWarning } from 'react-icons/pi';
import { useTenant } from '@/context/TenantContext';
import {
  SUPPORTED_CURRENCIES,
  currencyInfo,
  formatMoney,
  getCurrencyCode,
  setActiveCurrency,
} from '@/lib/currency';
import { getTenantCurrency, saveTenantCurrency } from '@/services/tenantCurrency.service';

export default function TenantCurrencySettings() {
  const { data: session } = useSession();
  const { tenantSlug } = useTenant();
  const token = (session?.user as { token?: string } | undefined)?.token;
  const [saved, setSaved] = useState(getCurrencyCode());
  const [choice, setChoice] = useState(getCurrencyCode());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    let live = true;
    getTenantCurrency(token, tenantSlug)
      .then((r) => {
        if (!live) return;
        setSaved(r.currency);
        setChoice(r.currency);
      })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [token, tenantSlug]);

  const dirty = choice !== saved;
  const next = currencyInfo(choice);

  async function save() {
    if (!token || !dirty) return;
    setSaving(true);
    try {
      const r = await saveTenantCurrency(token, choice, tenantSlug);
      setActiveCurrency(r.currency);
      toast.success(`Currency set to ${r.currency}. Reloading…`);
      // Full reload so every page — and labels computed at import time — redraw.
      window.setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      toast.error((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <div
      id="general_currency"
      className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
    >
      <div className="flex items-center gap-3 border-b border-gray-100 px-6 py-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#b20202]/10 text-[#b20202]">
          <PiCurrencyCircleDollar size={16} />
        </span>
        <h3 className="text-sm font-semibold text-gray-800">Currency</h3>
        <span className="ml-auto text-xs text-gray-400">Applies across all of Core</span>
      </div>

      <div className="space-y-4 px-6 py-5">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block min-w-[260px] flex-1">
            <span className="text-sm font-medium text-gray-800">Business currency</span>
            <span className="mt-0.5 block text-xs text-gray-500">
              Prices, invoices, POS, purchases, reports and documents show amounts in this currency.
            </span>
            <select
              value={choice}
              disabled={loading || saving}
              onChange={(e) => setChoice(e.target.value)}
              aria-label="Business currency"
              className="mt-2 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-[#b20202] focus:outline-none focus:ring-2 focus:ring-[#b20202]/20 disabled:opacity-60"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.symbol})
                </option>
              ))}
            </select>
          </label>
          <div className="rounded-lg bg-gray-50 px-4 py-2.5 text-sm">
            <span className="block text-xs text-gray-500">Preview</span>
            <span className="font-semibold tabular-nums text-gray-900">
              {formatMoney(12500.5, { currency: choice })}
            </span>
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {dirty && (
          <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <PiWarning className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Amounts are <strong>not converted</strong>. A price saved as 5,000 will read{' '}
              <strong>{formatMoney(5000, { currency: choice, decimals: 0 })}</strong>. Switch
              currency before entering prices, or update prices after switching.
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          {dirty && (
            <button
              type="button"
              onClick={() => setChoice(saved)}
              disabled={saving}
              className="rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={!dirty || saving || loading || !token}
            className="rounded-lg bg-[#b20202] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#9a0202] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Saving…' : `Use ${next.code}`}
          </button>
        </div>
      </div>
    </div>
  );
}
