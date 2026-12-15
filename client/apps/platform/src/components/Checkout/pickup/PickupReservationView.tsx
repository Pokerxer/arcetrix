'use client';

/**
 * C2 — one pickup reservation: state, branch, window, items/total,
 * reservation code (server-rendered QR + backup), free cancel, and review of
 * a branch-proposed revision (old vs new total). No payment UI: the customer
 * pays at the till by the DrinksHarbour QR/link the shop shows.
 */
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PiArrowLeftBold, PiMapPinBold, PiClockBold, PiInfoBold, PiQrCodeBold, PiWarningCircleBold } from 'react-icons/pi';
import { pickupApi, PickupApiError } from './pickupApi';
import {
  allowedActions, errorCopy, formatMinor, formatWhen, formatWindow, qrSvgDataUri,
  revisionDiff, stateMeta, type PickupCode, type PickupReservation,
} from './pickupLogic';
import PickupStateChip from './PickupStateChip';

type Busy = null | 'code' | 'cancel' | 'accept' | 'reject';

export default function PickupReservationView({ id }: { id: string }) {
  const [reservation, setReservation] = useState<PickupReservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [code, setCode] = useState<PickupCode | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback((signal?: AbortSignal) => {
    setLoading(true); setLoadError(null);
    pickupApi.get(id, signal)
      .then((r) => { if (!signal?.aborted) setReservation(r); })
      .catch((e: PickupApiError) => { if (!signal?.aborted) setLoadError(errorCopy(e.status === 404 ? 'NOT_FOUND' : e.code, e.message)); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<PickupReservation>) => {
    if (busy) return;
    setBusy(kind); setActionError(null);
    try {
      const next = await fn();
      setReservation(next);
      // Any state change can invalidate a displayed code (revision, cancel).
      setCode(null);
      setConfirmCancel(false);
    } catch (e) {
      const err = e as PickupApiError;
      setActionError(errorCopy(err.code, err.message));
    } finally {
      setBusy(null);
    }
  };

  const showCode = async () => {
    if (busy) return;
    setBusy('code'); setActionError(null);
    try {
      setCode(await pickupApi.code(id));
    } catch (e) {
      const err = e as PickupApiError;
      setActionError(errorCopy(err.code, err.message));
    } finally {
      setBusy(null);
    }
  };

  if (loading && !reservation) {
    return <div className="space-y-3" aria-busy="true"><div className="h-8 w-1/2 rounded-lg bg-stone-100 animate-pulse" /><div className="h-48 rounded-2xl bg-stone-100 animate-pulse" /></div>;
  }
  if (!reservation) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center">
        <PiWarningCircleBold size={36} className="mx-auto text-red-400 mb-3" />
        <p className="font-semibold text-red-700 mb-4">{loadError || 'We could not load this reservation.'}</p>
        <button type="button" onClick={() => load()} className="px-4 py-2 rounded-lg border border-red-200 text-sm font-semibold text-red-700">Try again</button>
      </div>
    );
  }

  const r = reservation;
  const meta = stateMeta(r.state);
  const actions = allowedActions(r);
  const diff = actions.reviewRevision ? revisionDiff(r) : null;
  const windowText = formatWindow(r.pickupWindow);
  const qrSrc = code ? qrSvgDataUri(code.qrSvg) : null;
  const deadline = formatWhen(r.confirmDeadline);
  const heldUntil = formatWhen(r.holdExpiresAt);
  const showDeliveryCta = r.state === 'declined' || r.state === 'cancelled' || r.state === 'expired_unpaid';

  return (
    <div className="space-y-5">
      <Link href="/my-account/pickup" className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-500 hover:text-red-700">
        <PiArrowLeftBold size={14} /> Pickup reservations
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-stone-900">{r.tenantName} — {r.branch?.name}</h1>
          <p className="text-sm text-stone-500 mt-0.5">Reservation {r.number} · Nothing is paid online</p>
        </div>
        <PickupStateChip state={r.state} />
      </div>

      <div className={`rounded-xl border px-4 py-3 text-sm ${meta.terminal ? 'border-stone-200 bg-stone-50 text-stone-700' : 'border-blue-100 bg-blue-50/60 text-blue-900'}`} data-testid="pickup-state-detail">
        <p>
          {r.state === 'reserved_unconfirmed'
            ? `Waiting for ${r.branch?.name || 'the shop'} to confirm your items. Nothing has been charged.`
            : meta.detail}
        </p>
        {r.state === 'reserved_unconfirmed' && deadline && (
          <p className="text-xs mt-1">If the shop has not confirmed by {deadline}, the reservation is cancelled automatically.</p>
        )}
      </div>

      {showDeliveryCta && (
        <Link href="/shop" className="inline-block rounded-xl border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-700 hover:border-red-300">Shop with delivery instead</Link>
      )}

      {diff && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 space-y-3" aria-labelledby="pickup-revision-title" data-testid="pickup-revision">
          <h2 id="pickup-revision-title" className="text-base font-black text-amber-900">The shop proposed a change</h2>
          <p className="text-sm text-amber-900">
            Total <span className="line-through">{formatMinor(diff.oldTotalMinor)}</span> → <strong>{formatMinor(diff.newTotalMinor)}</strong>
            {diff.deltaMinor < 0 && <> (you save {formatMinor(-diff.deltaMinor)})</>}
          </p>
          <ul className="text-sm text-amber-900 space-y-1">
            {diff.lines.filter((l) => l.kind !== 'unchanged').map((l) => (
              <li key={l.lineId}>
                {l.name}{l.sizeLabel ? ` ${l.sizeLabel}` : ''}{l.packLabel ? ` · ${l.packLabel}` : ''}:{' '}
                {l.kind === 'removed' ? 'removed' : `${l.oldQuantity} → ${l.newQuantity}`}
                {' '}({formatMinor(l.oldLineTotalMinor)} → {formatMinor(l.newLineTotalMinor)})
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => run('accept', () => pickupApi.acceptRevision(r.id, diff.revision))}
              className="rounded-xl bg-[#b20202] px-4 py-2.5 text-sm font-black text-white disabled:opacity-50">
              {busy === 'accept' ? 'Accepting…' : `Accept new total ${formatMinor(diff.newTotalMinor)}`}
            </button>
            <button type="button" disabled={!!busy} onClick={() => run('reject', () => pickupApi.rejectRevision(r.id, diff.revision))}
              className="rounded-xl border border-amber-400 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 disabled:opacity-50">
              {busy === 'reject' ? 'Declining…' : 'Decline change'}
            </button>
          </div>
          <p className="text-xs text-amber-800">Declining is free and nothing is charged.</p>
        </section>
      )}

      <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-2 text-sm">
        {windowText && (
          <p className="flex items-start gap-2"><PiClockBold size={16} className="mt-0.5 text-stone-400" />
            <span><strong>Pickup</strong> {windowText}{heldUntil ? ` · held until ${heldUntil}` : ''}</span></p>
        )}
        {r.branch?.address && (
          <p className="flex items-start gap-2"><PiMapPinBold size={16} className="mt-0.5 text-stone-400" />
            <span><strong>Where</strong> {r.branch.address}{r.branch.hours ? ` · ${r.branch.hours}` : ''}</span></p>
        )}
        {r.branch?.instructions && (
          <p className="flex items-start gap-2"><PiInfoBold size={16} className="mt-0.5 text-stone-400" /><span>{r.branch.instructions}</span></p>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <ul className="divide-y divide-stone-100">
          {r.items.map((l) => {
            const variant = [l.sizeLabel, l.packLabel].filter(Boolean).join(' · ');
            return (
              <li key={l.lineId} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  <span className="font-semibold text-stone-900">{l.name}</span>
                  <span className="block text-xs text-stone-500">{variant ? `${variant} · ` : ''}{l.quantity} × {formatMinor(l.unitPriceMinor)}</span>
                </span>
                <span className="font-semibold text-stone-900 whitespace-nowrap">{formatMinor(l.lineTotalMinor)}</span>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-stone-200 bg-stone-50 px-5 py-3 text-sm">
          <span className="font-bold text-stone-700">Total — pay in store after you inspect</span>
          <span className="text-base font-black text-stone-900">{formatMinor(r.totalMinor)}</span>
        </div>
      </section>

      {actions.showCode && (
        <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3" data-testid="pickup-code-section">
          {code && qrSrc ? (
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <figure className="rounded-2xl border-4 border-dashed border-slate-800 p-3 bg-white">
                <figcaption className="text-center text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1">Reservation code — not a payment</figcaption>
                {/* eslint-disable-next-line @next/next/no-img-element -- data: URI from the server's SVG; <img> keeps it inert */}
                <img src={qrSrc} alt={`Reservation QR code. Backup code ${code.backupCode}`} width={200} height={200} className="h-[200px] w-[200px]" />
              </figure>
              <div className="text-sm text-stone-700 space-y-2">
                <p>Show this <strong>reservation</strong> code at the till. It holds your items — it is not a payment code.</p>
                <p>Backup code <span className="font-mono text-lg font-black tracking-widest text-stone-900">{code.backupCode}</span></p>
                <button type="button" disabled={!!busy} onClick={showCode} className="text-xs font-semibold text-stone-500 underline disabled:opacity-50">
                  {busy === 'code' ? 'Generating…' : 'Generate a new code (the old one stops working)'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {code && !qrSrc && (
                <p className="text-sm text-stone-700">Backup code <span className="font-mono text-lg font-black tracking-widest">{code.backupCode}</span> — the QR could not be shown; give the cashier this code.</p>
              )}
              <button type="button" disabled={!!busy} onClick={showCode}
                className="inline-flex items-center gap-2 rounded-xl bg-[#b20202] px-4 py-2.5 text-sm font-black text-white disabled:opacity-50">
                <PiQrCodeBold size={16} /> {busy === 'code' ? 'Generating…' : code ? 'Generate a new code' : 'Show reservation code'}
              </button>
              <p className="text-xs text-stone-500">Each time you show the code a fresh one is made and any earlier code stops working.</p>
            </>
          )}
        </section>
      )}

      {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}

      {actions.cancel && (
        <div className="pt-1">
          {confirmCancel ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm">
              <span className="text-stone-700">Cancel this reservation? It&apos;s free and nothing is charged.</span>
              <button type="button" disabled={!!busy} onClick={() => run('cancel', () => pickupApi.cancel(r.id))}
                className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                {busy === 'cancel' ? 'Cancelling…' : 'Yes, cancel'}
              </button>
              <button type="button" disabled={!!busy} onClick={() => setConfirmCancel(false)} className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700">Keep it</button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmCancel(true)} className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:border-red-300">
              Cancel reservation (free)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
