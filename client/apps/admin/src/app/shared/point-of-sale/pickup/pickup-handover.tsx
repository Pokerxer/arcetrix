'use client';

// P7 — Receipt & handover. Hand over is enabled only when the SERVER reports
// `paid` / `paid_uncollected` and the POS sale exists; Mark collected only
// after the server reports `handed_over`.

import { useState } from 'react';
import {
  PiArrowLeftBold,
  PiCheckCircleDuotone,
  PiCircleDashedDuotone,
} from 'react-icons/pi';
import { pickupApi } from './api';
import { canCollect, canHandover } from './actions';
import { formatDateTime, formatMinor } from './format';
import { messageForError } from './messages';
import {
  DisabledReason,
  MessageCard,
  PrimaryButton,
  SecondaryButton,
  StateChip,
} from './pickup-ui';
import type { PosReservation } from './types';
import type { PickupCtx } from './use-pickup-context';

const PAID_OR_LATER = ['paid', 'paid_uncollected', 'handed_over', 'collected'];

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-base">
      {ok ? (
        <PiCheckCircleDuotone
          aria-hidden
          className="h-6 w-6 text-emerald-600"
        />
      ) : (
        <PiCircleDashedDuotone aria-hidden className="h-6 w-6 text-gray-400" />
      )}
      <span className={ok ? 'text-gray-900' : 'text-gray-500'}>{children}</span>
      <span className="sr-only">{ok ? '(done)' : '(pending)'}</span>
    </li>
  );
}

export function PickupHandover({
  ctx,
  online,
  reservation,
  staffName,
  onReservation,
  onBack,
}: {
  ctx: PickupCtx;
  online: boolean;
  reservation: PosReservation;
  staffName: string | null;
  onReservation: (r: PosReservation) => void;
  onBack: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const paid = PAID_OR_LATER.includes(reservation.state);
  const saleReady = !!reservation.sale;
  const handoverAllowed = canHandover(reservation.state) && saleReady && online;
  const handoverReason = !online
    ? "You're offline. Reconnect to continue."
    : !canHandover(reservation.state)
      ? 'Waiting for server-verified payment.'
      : !saleReady
        ? 'Waiting for the POS sale to be recorded.'
        : undefined;
  const itemCount = reservation.items.reduce((n, i) => n + i.quantity, 0);

  const run = async (fn: () => Promise<PosReservation>) => {
    setBusy(true);
    setError(null);
    try {
      onReservation(await fn());
      setConfirming(false);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const collectedAt =
    reservation.events.find((e) => e.type === 'collected')?.at ??
    (reservation.state === 'collected' ? reservation.updatedAt : null);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <SecondaryButton onClick={onBack}>
          <PiArrowLeftBold aria-hidden className="inline h-4 w-4" /> Queue
        </SecondaryButton>
        <h1 className="text-lg font-bold text-gray-900">
          {reservation.number}
        </h1>
        <StateChip state={reservation.state} />
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <ul className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4">
          <Check ok={paid}>
            Payment verified{' '}
            {paid ? formatMinor(reservation.totalMinor) : '— pending'}
          </Check>
          <Check ok={saleReady}>
            POS sale {reservation.sale ? reservation.sale.number : '— pending'}
          </Check>
        </ul>

        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-sm text-gray-600">Customer</p>
          <p className="text-lg font-semibold">{reservation.firstName}</p>
          <ul className="mt-3 divide-y divide-gray-100">
            {reservation.items.map((i) => (
              <li
                key={i.lineId}
                className="flex justify-between py-2 text-base"
              >
                <span>
                  {i.name} {i.sizeLabel} {i.packLabel} ×{i.quantity}
                </span>
                <span>{formatMinor(i.lineTotalMinor)}</span>
              </li>
            ))}
          </ul>
        </div>

        {error != null && <MessageCard message={messageForError(error)} />}

        {reservation.state === 'collected' && (
          <MessageCard
            message={{
              title: 'Collected',
              body: `Collected ${formatDateTime(collectedAt)}${staffName ? ` by ${staffName}` : ''}. The order moves to History.`,
              tone: 'success',
            }}
          />
        )}
      </div>

      <footer className="border-t border-gray-200 bg-white p-4">
        {canCollect(reservation.state) ? (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="mr-auto text-base">
              Goods handed over. Confirm the customer has left with them.
            </p>
            <PrimaryButton
              onClick={() =>
                void run(() => pickupApi.collect(ctx, reservation.id))
              }
              busy={busy}
              disabled={!online}
            >
              Mark collected
            </PrimaryButton>
          </div>
        ) : confirming ? (
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p className="mr-auto text-base">
              Hand over {itemCount} {itemCount === 1 ? 'item' : 'items'} to{' '}
              {reservation.firstName}?
            </p>
            <SecondaryButton onClick={() => setConfirming(false)}>
              Back
            </SecondaryButton>
            <PrimaryButton
              onClick={() =>
                void run(() => pickupApi.handover(ctx, reservation.id))
              }
              busy={busy}
              disabled={!handoverAllowed}
            >
              Yes, hand over
            </PrimaryButton>
          </div>
        ) : reservation.state !== 'collected' ? (
          <div className="flex flex-col items-end">
            <PrimaryButton
              onClick={() => setConfirming(true)}
              disabled={!handoverAllowed}
            >
              Hand over order
            </PrimaryButton>
            <DisabledReason
              reason={handoverAllowed ? undefined : handoverReason}
            />
          </div>
        ) : (
          <div className="flex justify-end">
            <SecondaryButton onClick={onBack}>Back to queue</SecondaryButton>
          </div>
        )}
      </footer>
    </div>
  );
}
