'use client';
import { useEffect, useId, useState } from 'react';
import { PiArrowClockwise, PiMapPinLine, PiTruck } from 'react-icons/pi';
import { API_URL, fetchDeliveryEstimate, type DeliveryEstimate, type DeliveryEstimateItem } from '@/lib/api';
import { standingFreeDeliveryForState } from '@/lib/promoCopy';
import { NG_STATES } from '@/app/my-account/_constants';
import { formatDeliveryDateRange } from './DeliveryEta';

const naira = (value: number) => `₦${value.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
const FCT_STATE = 'Abuja (FCT)';
const DESTINATION_STATES = [FCT_STATE, ...NG_STATES.filter(state => state !== 'FCT Abuja')];
const pickerClass = 'min-h-11 max-w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus-visible:ring-2 focus-visible:ring-[#b20202]';

async function checkAbujaSameDay(state: string, lga: string, signal: AbortSignal) {
  const query = new URLSearchParams({ state, lga, checkout: 'true' });
  try {
    const response = await fetch(`${API_URL}/api/shipping/calculate?${query}`, { signal, credentials: 'omit', cache: 'no-store' });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload.success && payload.data?.deliveryDaysMin === 0 && payload.data?.deliveryDaysMax === 0;
  } catch {
    return false;
  }
}

export default function DeliveryEstimate({ items }: { items: DeliveryEstimateItem[] }) {
  const pickerId = useId();
  const [state, setStateName] = useState('');
  const [lga, setLga] = useState('');
  const [areas, setAreas] = useState<string[] | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [result, setResult] = useState<{
    key: string; estimate: DeliveryEstimate | null; sameDay: boolean; quotedAt: number;
  } | null>(null);
  // The preview API can switch sellers when a line lacks a size.
  const canQuote = items.length > 0 && items.every(item => Boolean(item.sizeId));
  const itemsJson = JSON.stringify(items);
  const quoteKey = JSON.stringify([state, lga, itemsJson, retryTick]);
  const current = state && result?.key === quoteKey ? result : null;
  const sameDay = current?.sameDay;
  const quotedAt = current?.quotedAt;
  const loading = Boolean(state && !current);
  const estimate = current?.estimate;
  const doorstep = estimate?.options.find(option => option.type === 'doorstep');
  const park = estimate?.options.find(option => option.type === 'pickup');
  const doorstepEta = doorstep && (formatDeliveryDateRange(
    sameDay ? 0 : doorstep.daysMin, sameDay ? 0 : doorstep.daysMax, quotedAt,
  ) ?? doorstep.eta);

  useEffect(() => {
    if (!state) return;
    const active = new AbortController();
    const apiState = state === FCT_STATE ? 'Federal Capital Territory' : state;
    fetch(`${API_URL}/api/shipping/lgas?state=${encodeURIComponent(apiState)}`, { signal: active.signal, credentials: 'omit' })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        if (!active.signal.aborted) setAreas(payload?.success && Array.isArray(payload.data) ? payload.data : []);
      })
      .catch(() => {
        if (!active.signal.aborted) setAreas([]);
      });
    return () => active.abort();
  }, [state]);

  useEffect(() => {
    if (!state || !canQuote) return;
    const active = new AbortController();
    const timer = setTimeout(async () => {
      const lines = JSON.parse(itemsJson) as DeliveryEstimateItem[];
      const response = await fetchDeliveryEstimate(lines, { state, lga: lga || undefined }, active.signal);
      if (active.signal.aborted) return;
      const quotedAt = Date.now();
      // The address quote supplies only the cutoff verdict. The parcel quote
      // owns the selected variants, fulfilment origins and estimated prices.
      const allLocal = response?.fulfilledBy?.length && response.fulfilledBy.every(parcel => parcel.items === 'local');
      const isSameDay = state === FCT_STATE && !!lga && !!allLocal && await checkAbujaSameDay(state, lga, active.signal);
      if (!active.signal.aborted) setResult({ key: quoteKey, estimate: response, sameDay: isSameDay, quotedAt });
    }, 250);
    return () => { clearTimeout(timer); active.abort(); };
  }, [state, lga, canQuote, itemsJson, quoteKey]);

  if (!canQuote) {
    return (
      <section aria-label="Delivery estimate" className="rounded-2xl border border-zinc-200 p-4">
        <p className="text-xs text-zinc-600">Delivery will be calculated at checkout.</p>
      </section>
    );
  }

  return (
    <section aria-label="Delivery estimate" className="rounded-2xl border border-zinc-200 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={pickerId} className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
          <PiMapPinLine size={18} aria-hidden /> Delivery
        </label>
        <select
          id={pickerId}
          aria-describedby={state ? undefined : `${pickerId}-address`}
          value={state}
          onChange={(event) => {
            setStateName(event.target.value);
            setLga('');
            setAreas(null);
            setResult(null);
          }}
          className={pickerClass}
        >
          <option value="">Select destination for an estimate</option>
          {DESTINATION_STATES.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        {state && (
          <select
            aria-label="Delivery area (LGA)"
            value={lga}
            onChange={(event) => { setLga(event.target.value); setResult(null); }}
            disabled={!areas?.length}
            className={pickerClass}
          >
            <option value="">{!areas ? 'Loading delivery areas…' : areas.length ? 'Select delivery area (optional)' : 'State estimate only'}</option>
            {areas?.map(area => <option key={area} value={area}>{area}</option>)}
          </select>
        )}
      </div>
      {!state && (
        <p id={`${pickerId}-address`} className="mt-2 text-xs text-zinc-600">
          Delivery price and timing depend on your address.
        </p>
      )}
      {current && !doorstep && (
        <p role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-700">
          Could not load a delivery estimate.
          <button type="button" onClick={() => setRetryTick(tick => tick + 1)}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 font-semibold text-red-700 hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-[#b20202]">
            <PiArrowClockwise size={12} aria-hidden /> Retry
          </button>
        </p>
      )}
      <div role="status">
        {loading && <p className="mt-2 text-xs text-zinc-500">Checking delivery options…</p>}
        {doorstep && (
          <div role="group" aria-labelledby={`${pickerId}-doorstep`} className="mt-3 flex items-start gap-2 rounded-xl bg-zinc-50 p-3">
            <PiTruck size={16} className="mt-0.5 shrink-0 text-zinc-500" aria-hidden />
            <div className="min-w-0 flex-1">
              <p id={`${pickerId}-doorstep`} className="text-sm font-semibold text-zinc-900">Doorstep delivery</p>
              {doorstepEta && (
                <p className="text-xs text-zinc-600">
                  {sameDay ? `Same-day estimate · ${doorstepEta} for orders placed before noon Abuja time.` : `Est. arrival ${doorstepEta}`}
                </p>
              )}
              <p className="text-xs text-zinc-600">We’ll confirm the price and timing using your full address at checkout.</p>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-zinc-900">
              {doorstep.fee > 0 ? naira(doorstep.fee) : 'Free'}
            </p>
          </div>
        )}
        {doorstep && park && (
          <div role="group" aria-labelledby={`${pickerId}-park`} className="mt-2 flex items-start gap-2 rounded-xl border border-zinc-200 p-3">
            <div className="min-w-0 flex-1">
              <p id={`${pickerId}-park`} className="text-sm font-semibold text-zinc-900">Park collection estimate</p>
              <p className="text-xs text-zinc-600">Est. arrival {formatDeliveryDateRange(park.daysMin, park.daysMax, quotedAt) ?? park.eta}</p>
              <p className="text-xs text-zinc-600">Unavailable at checkout.</p>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-zinc-900">{naira(park.fee)}</p>
          </div>
        )}
      </div>
      {/* Audit item 3: when this quantity is not yet free, state the standing
          program's minimum for the chosen destination — the threshold is the
          server's own freeDeliveryThreshold for that state, never a local
          constant. Skipped once an option is already free for this basket. */}
      {estimate && doorstep && doorstep.fee > 0 && estimate.freeDeliveryThreshold > 0 && (
        <p role="status" className="mt-2 text-xs text-zinc-500">
          {standingFreeDeliveryForState(state, estimate.freeDeliveryThreshold)}
        </p>
      )}
    </section>
  );
}
