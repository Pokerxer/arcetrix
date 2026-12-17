'use client';

/** C2 list — the customer's pickup reservations (my-account). */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PiStorefrontBold, PiCaretRightBold } from 'react-icons/pi';
import { pickupApi } from './pickupApi';
import { formatMinor, formatWhen, normaliseMine, type PickupReservation } from './pickupLogic';
import PickupStateChip from './PickupStateChip';

export default function PickupReservationList() {
  const [rows, setRows] = useState<PickupReservation[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    pickupApi.mine(controller.signal)
      .then((data) => { if (!controller.signal.aborted) setRows(normaliseMine(data)); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-stone-900">Pickup reservations</h1>
        <p className="text-sm text-stone-500 mt-0.5">Reserve online, inspect in store, pay at the counter.</p>
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <p className="font-semibold text-red-700 mb-3">We couldn&apos;t load your pickup reservations.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="px-4 py-2 rounded-lg border border-red-200 text-sm font-semibold text-red-700">Try again</button>
        </div>
      ) : rows === null ? (
        <div className="space-y-3" aria-busy="true">{[0, 1].map((i) => <div key={i} className="h-20 rounded-2xl bg-stone-100 animate-pulse" />)}</div>
      ) : rows.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center">
          <PiStorefrontBold size={32} className="mx-auto text-stone-300 mb-2" />
          <p className="font-semibold text-stone-700">No pickup reservations yet.</p>
          <p className="text-sm text-stone-500 mt-1">When a shop near you offers pickup for your basket, you&apos;ll see the option at checkout.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/my-account/pickup/${encodeURIComponent(r.id)}`}
                className="flex items-center gap-4 bg-white border border-stone-200 rounded-2xl px-5 py-4 hover:border-red-300 transition-all">
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-stone-900 truncate">{r.tenantName} — {r.branch?.name}</span>
                  <span className="block text-xs text-stone-500 mt-0.5">{r.number}{formatWhen(r.createdAt) ? ` · ${formatWhen(r.createdAt)}` : ''} · {formatMinor(r.totalMinor)}</span>
                  {r.pendingRevision && <span className="block text-xs font-semibold text-amber-700 mt-1">The shop proposed a change — review it</span>}
                </span>
                <PickupStateChip state={r.state} />
                <PiCaretRightBold size={14} className="text-stone-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
