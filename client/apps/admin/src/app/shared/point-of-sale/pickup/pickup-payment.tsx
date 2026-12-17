'use client';

// P6 — Collect payment. Shows the DrinksHarbour payment QR (solid brand frame,
// amount inside, countdown) and polls server-side payment status. There is no
// "mark paid" / cash / override control: only provider verification, reported
// by the server, can move the order to paid.

import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { PiArrowLeftBold } from 'react-icons/pi';
import { PickupApiError, pickupApi } from './api';
import { canHandover } from './actions';
import { formatCountdown, formatMinor, remainingMs } from './format';
import {
  ERROR_MESSAGES,
  PAYMENT_META,
  messageForError,
  reasonText,
} from './messages';
import { startPoller, type Poller } from './polling';
import {
  MessageCard,
  Pill,
  PrimaryButton,
  SecondaryButton,
  useNow,
} from './pickup-ui';
import type {
  PaymentAttempt,
  PaymentStatus,
  PaymentStatusState,
  PosReservation,
} from './types';
import type { PickupCtx } from './use-pickup-context';

const OPEN_SUSPENSE_STATES = ['open', 'refund_required', 'refund_pending'];
const RETRYABLE: PaymentStatusState[] = ['failed', 'expired', 'superseded'];

export function PickupPayment({
  ctx,
  online,
  reservation,
  initialAttempt,
  onReservation,
  onBack,
  onContinue,
}: {
  ctx: PickupCtx;
  online: boolean;
  reservation: PosReservation;
  initialAttempt: PaymentAttempt;
  onReservation: (r: PosReservation) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const [attempt, setAttempt] = useState<PaymentAttempt>(initialAttempt);
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [pollError, setPollError] = useState(false);
  const [stopped, setStopped] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [issuing, setIssuing] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [cancelling, setCancelling] = useState(false);
  const poller = useRef<Poller | null>(null);
  const attemptRef = useRef(attempt);
  attemptRef.current = attempt;
  const now = useNow(1000);

  const refreshOrder = useCallback(async () => {
    try {
      onReservation(await pickupApi.getOrder(ctx, reservation.id));
    } catch {
      /* the status strip already shows the server state; the page retries on navigation */
    }
  }, [ctx, reservation.id, onReservation]);

  useEffect(() => {
    if (!online) return;
    setStopped(null);
    let lastState: PaymentStatusState | null = null;
    const p = startPoller({
      fetchOnce: (signal) =>
        pickupApi.paymentStatus({ ...ctx, signal }, reservation.id),
      onStatus: (s) => {
        lastState = s.state;
        setStatus(s);
        setPollError(false);
        if (s.attempt) setAttempt(s.attempt);
      },
      onError: () => setPollError(true),
      onStop: (reason) => {
        if (reason === 'max_polls' || reason === 'timeout') setStopped(reason);
        // `none` right after issuing = server not caught up; let the cashier re-check.
        if (reason === 'terminal' && lastState === 'none') setStopped('none');
        if (reason === 'terminal') void refreshOrder();
      },
      expiresAt: () => attemptRef.current.expiresAt,
    });
    poller.current = p;
    return () => p.stop();
    // `run` restarts polling (new attempt or "Check again"); attempt changes from
    // polling itself must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, reservation.id, run, online]);

  const state: PaymentStatusState = status?.state ?? attempt.state;
  const meta = PAYMENT_META[state];
  const left = remainingMs(attempt.expiresAt, now);
  const paidOnServer =
    canHandover(reservation.state) ||
    (status ? canHandover(status.reservationState) : false);

  const issueNew = async () => {
    setIssuing(true);
    setActionError(null);
    try {
      const next = await pickupApi.createPaymentLink(ctx, reservation.id, 'qr');
      setAttempt(next);
      setStatus(null);
      setRun((r) => r + 1);
    } catch (e) {
      setActionError(e);
    } finally {
      setIssuing(false);
    }
  };

  const cancelFree = async () => {
    setCancelling(true);
    try {
      onReservation(
        await pickupApi.cancel(ctx, reservation.id, 'price_check_failed')
      );
      onBack();
    } catch (e) {
      setActionError(e);
    } finally {
      setCancelling(false);
    }
  };

  const priceFailed =
    actionError instanceof PickupApiError &&
    actionError.code === 'PRICE_CHECK_FAILED';
  const showQr = state === 'pending' || state === 'uncertain';
  // Held for reconciliation: never offer a new payment code (server refuses too).
  const reviewError =
    actionError instanceof PickupApiError &&
    actionError.code === 'PAYMENT_UNDER_REVIEW';
  // Only unresolved review rows block a retry; resolved/refunded ones are history.
  const openSuspense = (status?.suspense ?? []).filter((s) => OPEN_SUSPENSE_STATES.includes(s.state));
  const underReview = openSuspense.length > 0 || reviewError;
  const canRetry = RETRYABLE.includes(state) && !underReview;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <SecondaryButton onClick={onBack}>
          <PiArrowLeftBold aria-hidden className="inline h-4 w-4" /> Back to
          order
        </SecondaryButton>
        <h1 className="text-lg font-bold text-gray-900">
          Collect payment · {reservation.number}
        </h1>
        <span className="ml-auto">
          <Pill tone={meta.tone}>{meta.title}</Pill>
        </span>
      </header>

      <div className="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-2">
        <div className="flex flex-col items-center">
          {showQr ? (
            <figure className="w-full max-w-sm overflow-hidden rounded-2xl border-4 border-[#b20202] bg-white">
              <figcaption className="bg-[#b20202] px-4 py-3 text-center text-lg font-bold text-white">
                PAY {formatMinor(attempt.amountMinor)} · DrinksHarbour
              </figcaption>
              <div className="flex justify-center p-6">
                <QRCodeSVG
                  value={attempt.checkoutUrl}
                  size={240}
                  level="M"
                  aria-label={`Payment QR code for ${formatMinor(attempt.amountMinor)}`}
                />
              </div>
              <div className="border-t border-gray-100 px-4 py-3 text-center text-sm text-gray-700">
                Payment code · {reservation.number} ·{' '}
                {left > 0 ? (
                  <span aria-live="off">
                    expires in{' '}
                    <strong className="tabular-nums">
                      {formatCountdown(left)}
                    </strong>
                  </span>
                ) : (
                  <strong>expired — waiting for provider confirmation</strong>
                )}
              </div>
            </figure>
          ) : (
            <div className="flex aspect-square w-full max-w-sm items-center justify-center rounded-2xl border-4 border-dashed border-gray-300 p-6 text-center text-gray-500">
              No payment code is showing.{' '}
              {canRetry ? 'Issue a new one below.' : ''}
            </div>
          )}
          <p className="mt-3 max-w-sm text-center text-sm text-gray-600">
            Only DrinksHarbour payment. No cash, no transfer to the shop, no
            shop POS terminal.
          </p>
        </div>

        <div className="space-y-4">
          <dl className="rounded-2xl border border-gray-200 bg-white p-4 text-base">
            <div className="flex justify-between py-1">
              <dt className="text-gray-600">Total to pay</dt>
              <dd className="font-bold">{formatMinor(attempt.amountMinor)}</dd>
            </div>
            <div className="flex justify-between py-1">
              <dt className="text-gray-600">Reference</dt>
              <dd className="font-mono text-sm">{attempt.reference}</dd>
            </div>
          </dl>
          <p className="text-sm text-gray-600">
            The customer scans with their banking app. We confirm payment with
            the provider — a screenshot is not proof of payment.
          </p>

          <div aria-live="polite">
            <MessageCard
              message={meta}
              extra={
                <>
                  {state === 'pending' && (
                    <p className="mt-1 text-sm">
                      Checking automatically. There is no manual
                      &ldquo;paid&rdquo; control.
                    </p>
                  )}
                  {pollError && (
                    <p className="mt-1 text-sm">
                      Couldn&apos;t reach the server on the last check — still
                      trying.
                    </p>
                  )}
                  {stopped && (
                    <p className="mt-1 text-sm">
                      Stopped checking automatically.
                    </p>
                  )}
                </>
              }
            />
          </div>

          {underReview && (
            <MessageCard
              message={ERROR_MESSAGES.PAYMENT_UNDER_REVIEW}
              extra={
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {openSuspense.map((s) => (
                    <li key={s.id}>
                      {s.kind.replace(/_/g, ' ')} · {formatMinor(s.amountMinor)}{' '}
                      {s.currency && s.currency !== 'NGN' ? s.currency : ''} · {s.state}
                    </li>
                  ))}
                </ul>
              }
            />
          )}
          {actionError != null && !reviewError && (
            <MessageCard
              message={messageForError(actionError)}
              extra={
                actionError instanceof PickupApiError &&
                actionError.reasons.length > 0 ? (
                  <ul className="mt-2 list-disc pl-5 text-sm">
                    {actionError.reasons.map((r) => (
                      <li key={r}>{reasonText(r)}</li>
                    ))}
                  </ul>
                ) : null
              }
            />
          )}

          <div className="flex flex-wrap gap-3">
            {paidOnServer ? (
              <PrimaryButton onClick={onContinue} className="flex-1">
                Continue to receipt
              </PrimaryButton>
            ) : state === 'verified' ? (
              <SecondaryButton
                onClick={() => void refreshOrder()}
                disabled={!online}
              >
                Payment verified — finishing the sale. Check again
              </SecondaryButton>
            ) : priceFailed ? (
              <PrimaryButton
                onClick={() => void cancelFree()}
                busy={cancelling}
                disabled={!online}
                className="flex-1"
              >
                Cancel order free
              </PrimaryButton>
            ) : canRetry ? (
              <PrimaryButton
                onClick={() => void issueNew()}
                busy={issuing}
                disabled={!online}
                className="flex-1"
              >
                {state === 'failed' ? 'Try again' : 'New payment code'}
              </PrimaryButton>
            ) : null}
            {stopped && !paidOnServer && (
              <SecondaryButton
                onClick={() => setRun((r) => r + 1)}
                disabled={!online}
              >
                Check again
              </SecondaryButton>
            )}
          </div>
          {state === 'uncertain' && (
            <p className="text-sm text-gray-600">
              {ERROR_MESSAGES.PREVIOUS_ATTEMPT_UNCERTAIN.body}
            </p>
          )}
          {state === 'mismatch' && (
            <p className="text-sm font-semibold text-red-800">
              Handover is blocked. Call support if the customer is waiting.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
