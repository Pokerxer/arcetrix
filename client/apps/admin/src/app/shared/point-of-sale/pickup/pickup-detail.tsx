'use client';

// P2 (confirm / decline) + P4 (inspect) + routing to P5 / P6 / P7 for one
// reservation. Every enabled button comes from `actionAvailability`, which reads
// server state only. No sell, add-to-cart, mark-paid or price controls exist.

import { useState } from 'react';
import { PiArrowClockwiseDuotone, PiArrowLeftBold } from 'react-icons/pi';
import { PickupApiError, pickupApi } from './api';
import { actionAvailability, type PickupAction } from './actions';
import { formatDateTime, formatMinor, formatWindow } from './format';
import { messageForError, reasonText } from './messages';
import { PickupDeclineSheet } from './pickup-decline-sheet';
import { PickupHandover } from './pickup-handover';
import { PickupPayment } from './pickup-payment';
import { PickupRevision } from './pickup-revision';
import {
  DisabledReason,
  MessageCard,
  PrimaryButton,
  SecondaryButton,
  StateChip,
  focusRing,
} from './pickup-ui';
import type { PaymentAttempt, PosReservation } from './types';
import type { PickupCtx } from './use-pickup-context';

type View = 'detail' | 'revise' | 'payment' | 'handover';
const HANDOVER_VIEW_STATES = [
  'paid',
  'paid_uncollected',
  'handed_over',
  'collected',
];

export function PickupDetail({
  ctx,
  online,
  staffName,
  reservation,
  onReservation,
  onBack,
}: {
  ctx: PickupCtx;
  online: boolean;
  staffName: string | null;
  reservation: PosReservation;
  onReservation: (r: PosReservation) => void;
  onBack: () => void;
}) {
  const [view, setView] = useState<View>(() =>
    HANDOVER_VIEW_STATES.includes(reservation.state) ? 'handover' : 'detail'
  );
  const [attempt, setAttempt] = useState<PaymentAttempt | null>(null);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [sheet, setSheet] = useState<'decline' | 'cancel' | null>(null);
  const [busy, setBusy] = useState<PickupAction | 'refresh' | null>(null);
  const [error, setError] = useState<unknown>(null);

  const availability = actionAvailability(reservation, { online });
  const get = (a: PickupAction) => availability.find((x) => x.action === a);

  const run = async (
    action: PickupAction | 'refresh',
    fn: () => Promise<PosReservation>,
    after?: (r: PosReservation) => void
  ) => {
    setBusy(action);
    setError(null);
    try {
      const next = await fn();
      onReservation(next);
      setSheet(null);
      after?.(next);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  const collectPayment = async () => {
    const live = reservation.activeAttempt;
    if (live && (live.state === 'pending' || live.state === 'uncertain')) {
      setAttempt(live);
      setView('payment');
      return;
    }
    setBusy('collect_payment');
    setError(null);
    try {
      setAttempt(await pickupApi.createPaymentLink(ctx, reservation.id, 'qr'));
      setView('payment');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };

  const refresh = () =>
    run('refresh', () => pickupApi.getOrder(ctx, reservation.id));

  if (view === 'payment' && attempt) {
    return (
      <PickupPayment
        ctx={ctx}
        online={online}
        reservation={reservation}
        initialAttempt={attempt}
        onReservation={onReservation}
        onBack={() => {
          setView('detail');
          void refresh();
        }}
        onContinue={() => setView('handover')}
      />
    );
  }
  // Server says paid (e.g. after a refresh) → the only next step is P7.
  if (view === 'handover' || HANDOVER_VIEW_STATES.includes(reservation.state)) {
    return (
      <PickupHandover
        ctx={ctx}
        online={online}
        reservation={reservation}
        staffName={staffName}
        onReservation={onReservation}
        onBack={onBack}
      />
    );
  }

  const confirmAction = get('confirm');
  const allTicked = reservation.items.every((i) => ticked[i.lineId]);
  const priceFailed =
    error instanceof PickupApiError && error.code === 'PRICE_CHECK_FAILED';
  const cancelAction = get('cancel');
  const payAction = get('collect_payment');
  const reviseAction = get('revise');
  const paidLabel = HANDOVER_VIEW_STATES.includes(reservation.state)
    ? formatMinor(reservation.totalMinor)
    : 'Nothing yet';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <SecondaryButton onClick={onBack}>
          <PiArrowLeftBold aria-hidden className="inline h-4 w-4" /> Queue
        </SecondaryButton>
        <h1 className="font-mono text-lg font-bold text-gray-900">
          {reservation.number}
        </h1>
        <StateChip state={reservation.state} />
        <span className="text-sm text-gray-600">
          Pickup {formatWindow(reservation.pickupWindow)}
        </span>
        {reservation.holdExpiresAt && (
          <span className="text-sm text-gray-600">
            · Hold until {formatDateTime(reservation.holdExpiresAt)}
          </span>
        )}
        <SecondaryButton
          className="ml-auto"
          onClick={() => void refresh()}
          busy={busy === 'refresh'}
          disabled={!online}
          aria-label="Refresh order"
        >
          <PiArrowClockwiseDuotone aria-hidden className="inline h-5 w-5" />
        </SecondaryButton>
      </header>

      <div className="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {view === 'revise' ? (
            <PickupRevision
              ctx={ctx}
              online={online}
              reservation={reservation}
              onReservation={onReservation}
              onClose={() => setView('detail')}
            />
          ) : (
            <>
              <h2 className="text-lg font-semibold">
                {confirmAction
                  ? 'Set these items aside'
                  : 'Let the customer inspect'}
              </h2>
              <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
                {reservation.items.map((item) => (
                  <li key={item.lineId} className="flex items-center gap-3 p-3">
                    {confirmAction && (
                      <input
                        type="checkbox"
                        id={`tick-${item.lineId}`}
                        checked={!!ticked[item.lineId]}
                        onChange={(e) =>
                          setTicked((t) => ({
                            ...t,
                            [item.lineId]: e.target.checked,
                          }))
                        }
                        className={`h-7 w-7 accent-[#b20202] ${focusRing}`}
                      />
                    )}
                    <label
                      htmlFor={
                        confirmAction ? `tick-${item.lineId}` : undefined
                      }
                      className="min-w-0 flex-1 text-base"
                    >
                      {item.name} {item.sizeLabel} {item.packLabel}
                      <span className="ml-2 font-semibold">
                        ×{item.quantity}
                      </span>
                    </label>
                    <span className="text-base font-semibold">
                      {formatMinor(item.lineTotalMinor)}
                    </span>
                  </li>
                ))}
              </ul>
              {confirmAction && (
                <p className="text-sm text-gray-600">
                  Tick each item once it is physically set aside. Confirming
                  holds stock for this order only.
                </p>
              )}
              {reviseAction && (
                <div>
                  <SecondaryButton
                    onClick={() => setView('revise')}
                    disabled={!reviseAction.enabled}
                  >
                    Customer wants a change? Change items…
                  </SecondaryButton>
                  <DisabledReason reason={reviseAction.reason} />
                </div>
              )}
            </>
          )}

          {reservation.pendingRevision && (
            <MessageCard
              message={{
                title: 'Waiting for the customer to accept a change',
                body: `Was ${formatMinor(reservation.pendingRevision.previousTotalMinor)} → new total ${formatMinor(reservation.pendingRevision.totalMinor)}. Payment can start once they accept on their phone.`,
                tone: 'warning',
              }}
            />
          )}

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

          {sheet === 'decline' && (
            <PickupDeclineSheet
              number={reservation.number}
              busy={busy === 'decline'}
              disabled={!get('decline')?.enabled}
              onCancel={() => setSheet(null)}
              onDecline={(reason, note) =>
                void run('decline', () =>
                  pickupApi.decline(ctx, reservation.id, reason, note)
                )
              }
            />
          )}
          {sheet === 'cancel' && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pickup-cancel-title"
              className="rounded-2xl border border-gray-200 bg-white p-4 shadow-lg"
            >
              <h2 id="pickup-cancel-title" className="text-lg font-bold">
                Cancel {reservation.number} and release held items?
              </h2>
              <p className="mt-1 text-base text-gray-700">
                Nothing has been charged.
              </p>
              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <SecondaryButton onClick={() => setSheet(null)}>
                  Back
                </SecondaryButton>
                <PrimaryButton
                  busy={busy === 'cancel'}
                  disabled={!cancelAction?.enabled}
                  onClick={() =>
                    void run('cancel', () =>
                      pickupApi.cancel(
                        ctx,
                        reservation.id,
                        priceFailed ? 'price_check_failed' : 'customer_declined'
                      )
                    )
                  }
                >
                  Cancel order free
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>

        <aside className="h-fit space-y-2 rounded-2xl border border-gray-200 bg-white p-4 text-base">
          <div className="flex justify-between">
            <span className="text-gray-600">Customer</span>
            <span className="font-semibold">{reservation.firstName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Reserved</span>
            <span className="font-semibold">
              {formatMinor(reservation.totalMinor)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Paid</span>
            <span>{paidLabel}</span>
          </div>
          {reservation.state !== 'reserved_unconfirmed' &&
            !HANDOVER_VIEW_STATES.includes(reservation.state) && (
              <p className="pt-2 text-sm text-gray-600">
                Reservation code scanned — not paid.
              </p>
            )}
        </aside>
      </div>

      {view === 'detail' && !sheet && (
        <footer className="flex flex-wrap items-start justify-between gap-3 border-t border-gray-200 bg-white p-4">
          {confirmAction ? (
            <>
              <SecondaryButton
                onClick={() => setSheet('decline')}
                disabled={!get('decline')?.enabled}
              >
                Decline…
              </SecondaryButton>
              <div className="flex flex-col items-end">
                <PrimaryButton
                  busy={busy === 'confirm'}
                  disabled={!confirmAction.enabled || !allTicked}
                  onClick={() =>
                    void run('confirm', () =>
                      pickupApi.confirm(ctx, reservation.id)
                    )
                  }
                >
                  Confirm &amp; hold items
                </PrimaryButton>
                <DisabledReason
                  reason={
                    !confirmAction.enabled
                      ? confirmAction.reason
                      : !allTicked
                        ? 'Tick every item first.'
                        : undefined
                  }
                />
              </div>
            </>
          ) : payAction ? (
            <>
              <div>
                <SecondaryButton
                  onClick={() => setSheet('cancel')}
                  disabled={!cancelAction?.enabled}
                >
                  Customer declines — cancel free
                </SecondaryButton>
                <DisabledReason reason={cancelAction?.reason} />
              </div>
              <div className="flex flex-col items-end">
                {priceFailed ? (
                  <PrimaryButton
                    onClick={() => setSheet('cancel')}
                    disabled={!cancelAction?.enabled}
                  >
                    Cancel order free
                  </PrimaryButton>
                ) : (
                  <PrimaryButton
                    busy={busy === 'collect_payment'}
                    disabled={!payAction.enabled}
                    onClick={() => void collectPayment()}
                  >
                    Collect payment {formatMinor(reservation.totalMinor)}
                  </PrimaryButton>
                )}
                <DisabledReason reason={payAction.reason} />
              </div>
            </>
          ) : (
            <p className="text-base text-gray-600">
              No actions available in this state.
            </p>
          )}
        </footer>
      )}
    </div>
  );
}
