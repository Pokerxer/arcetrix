'use client';

// P5 — Change items, reduce only. Steppers can only go down; the server
// rechecks stock + price, never raises the confirmed price, and returns the
// authoritative new total as `pendingRevision`, which the customer must accept.

import { useMemo, useState } from 'react';
import { PickupApiError, pickupApi } from './api';
import { formatMinor } from './format';
import { messageForError, reasonText } from './messages';
import { checkRevision, initialDraft, stepQuantity } from './revision';
import {
  MessageCard,
  PrimaryButton,
  SecondaryButton,
  focusRing,
} from './pickup-ui';
import type { PosReservation } from './types';
import type { PickupCtx } from './use-pickup-context';

export function PickupRevision({
  ctx,
  online,
  reservation,
  onReservation,
  onClose,
}: {
  ctx: PickupCtx;
  online: boolean;
  reservation: PosReservation;
  onReservation: (r: PosReservation) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => initialDraft(reservation.items));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const check = useMemo(
    () => checkRevision(reservation.items, draft),
    [reservation.items, draft]
  );

  const submit = async () => {
    if (!check.ok) return;
    setBusy(true);
    setError(null);
    try {
      onReservation(
        await pickupApi.proposeRevision(ctx, reservation.id, check.lines)
      );
      onClose();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Change items" className="space-y-4">
      <h2 className="text-lg font-bold">Change items · {reservation.number}</h2>
      <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
        {reservation.items.map((item) => {
          const qty = draft[item.lineId] ?? item.quantity;
          return (
            <li
              key={item.lineId}
              className="flex flex-wrap items-center gap-3 p-3"
            >
              <span className="min-w-0 flex-1 text-base">
                {item.name} {item.sizeLabel} {item.packLabel}
                <span className="block text-sm text-gray-500">
                  Reserved ×{item.quantity} · {formatMinor(item.unitPriceMinor)}{' '}
                  each
                </span>
              </span>
              <div
                className="flex items-center gap-2"
                role="group"
                aria-label={`Quantity for ${item.name}`}
              >
                <button
                  type="button"
                  aria-label="Decrease"
                  disabled={qty <= 0}
                  onClick={() =>
                    setDraft((d) =>
                      stepQuantity(reservation.items, d, item.lineId, -1)
                    )
                  }
                  className={`min-h-14 min-w-14 rounded-xl border border-gray-300 text-xl disabled:opacity-40 ${focusRing}`}
                >
                  −
                </button>
                <span
                  aria-live="polite"
                  className="w-8 text-center text-lg font-semibold tabular-nums"
                >
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase"
                  disabled={qty >= item.quantity}
                  onClick={() =>
                    setDraft((d) =>
                      stepQuantity(reservation.items, d, item.lineId, +1)
                    )
                  }
                  className={`min-h-14 min-w-14 rounded-xl border border-gray-300 text-xl disabled:opacity-40 ${focusRing}`}
                >
                  +
                </button>
              </div>
              <SecondaryButton
                onClick={() => setDraft((d) => ({ ...d, [item.lineId]: 0 }))}
                disabled={qty === 0}
              >
                Remove
              </SecondaryButton>
            </li>
          );
        })}
      </ul>

      <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-base">
        <p>
          Was <strong>{formatMinor(reservation.totalMinor)}</strong> → estimate{' '}
          <strong>{formatMinor(check.estimatedTotalMinor)}</strong>
        </p>
        <p className="mt-1 text-sm text-gray-600">
          The server rechecks stock and price; the new total can only go down.
          The customer must accept it on their phone before payment. Any unpaid
          payment code for this order is cancelled and replaced.
        </p>
        {check.changed && check.errors.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-sm text-red-800">
            {check.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </div>

      {error != null && (
        <MessageCard
          message={messageForError(error)}
          extra={
            error instanceof PickupApiError && error.reasons.length > 0 ? (
              <ul className="mt-2 list-disc pl-5 text-sm">
                {error.reasons.map((r) => (
                  <li key={r}>{reasonText(r)}</li>
                ))}
              </ul>
            ) : null
          }
        />
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <SecondaryButton onClick={onClose}>Discard changes</SecondaryButton>
        <PrimaryButton
          onClick={() => void submit()}
          busy={busy}
          disabled={!online || !check.ok}
        >
          Send change to customer
        </PrimaryButton>
      </div>
    </section>
  );
}
