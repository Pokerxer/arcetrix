'use client';

// P3 scan / backup-code field + P8 result cards. Lookup never changes state on
// the server; it only opens a reservation. A keyboard-wedge scanner types into
// the focused field and presses Enter, which submits the form.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { PiCameraDuotone, PiMagnifyingGlassBold } from 'react-icons/pi';
import { pickupApi } from './api';
import { formatDateTime } from './format';
import { createLookupGate, isLookupCandidate, normaliseCode } from './lookup';
import {
  outcomeForLookupError,
  outcomeForReservation,
  type ScanOutcome,
} from './messages';
import { PickupCamera } from './pickup-camera';
import {
  MessageCard,
  PrimaryButton,
  SecondaryButton,
  focusRing,
} from './pickup-ui';
import type { PosReservation } from './types';
import type { PickupCtx } from './use-pickup-context';

export function PickupScan({
  ctx,
  online,
  onOpen,
}: {
  ctx: PickupCtx;
  online: boolean;
  onOpen: (reservation: PosReservation) => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [outcome, setOutcome] = useState<Exclude<
    ScanOutcome,
    { kind: 'open' }
  > | null>(null);
  const gate = useRef(createLookupGate());
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  const refocus = () => requestAnimationFrame(() => input.current?.focus());

  const lookup = useCallback(
    async (raw: string, fromCamera = false) => {
      if (!online || !isLookupCandidate(raw)) return;
      const code = normaliseCode(raw);
      if (!gate.current.tryBegin(code, Date.now())) return;
      if (fromCamera) setCamera(false);
      setBusy(true);
      setOutcome(null);
      try {
        const reservation = await pickupApi.lookup(ctx, code);
        if (!mounted.current) return;
        const result = outcomeForReservation(reservation);
        if (result.kind === 'open') {
          setValue('');
          onOpen(result.reservation);
        } else {
          setOutcome(result);
        }
      } catch (error) {
        if (!mounted.current) return;
        const result = outcomeForLookupError(error);
        if (result.kind !== 'open') setOutcome(result);
      } finally {
        gate.current.end(Date.now());
        if (mounted.current) {
          setBusy(false);
          refocus();
        }
      }
    },
    [ctx, online, onOpen]
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void lookup(value);
  };

  const scanAgain = () => {
    gate.current.reset();
    setOutcome(null);
    setValue('');
    refocus();
  };

  const locked = outcome?.kind === 'locked';

  return (
    <section aria-label="Scan pickup code" className="space-y-3">
      <form onSubmit={submit} className="flex flex-wrap items-stretch gap-2">
        <label htmlFor="pickup-code" className="sr-only">
          Scan or type pickup code
        </label>
        <div className="relative min-w-0 flex-1">
          <PiMagnifyingGlassBold
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
          />
          <input
            ref={input}
            id="pickup-code"
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={!online}
            placeholder={
              online
                ? 'Scan or type pickup code (e.g. 7KQ4-2M9X)'
                : 'Offline — scanning disabled'
            }
            aria-describedby="pickup-code-help"
            className={`min-h-16 w-full rounded-xl border border-gray-300 bg-white pl-12 pr-4 text-lg ${focusRing} disabled:bg-gray-100`}
          />
        </div>
        <PrimaryButton
          type="submit"
          busy={busy}
          disabled={!online || !isLookupCandidate(value)}
        >
          Look up
        </PrimaryButton>
        <SecondaryButton
          onClick={() => {
            setCameraError(false);
            setCamera((c) => !c);
          }}
          disabled={!online}
          aria-pressed={camera}
          className="min-h-16"
        >
          <PiCameraDuotone aria-hidden className="inline h-5 w-5" />{' '}
          {camera ? 'Close camera' : 'Use camera'}
        </SecondaryButton>
      </form>
      <p id="pickup-code-help" className="text-sm text-gray-600">
        Scan the customer&apos;s RESERVATION code, or type the backup code and
        press Enter. Looking up only opens the reservation — it never takes
        payment, sells or moves stock.
      </p>

      {camera && online && (
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <PickupCamera
            onDecode={(text) => void lookup(text, true)}
            onUnavailable={() => {
              setCamera(false);
              setCameraError(true);
            }}
            isBusy={() => gate.current.inFlight}
          />
        </div>
      )}
      {cameraError && (
        <MessageCard
          message={{
            title: 'Camera unavailable',
            body: 'No camera, or access was refused. Use the scanner or type the backup code.',
            tone: 'neutral',
          }}
        />
      )}

      {!online && (
        <MessageCard
          message={{
            title: "You're offline",
            body: "Pickup lookups and payments need a connection. Don't hand over goods or take payment another way.",
            tone: 'neutral',
          }}
        />
      )}

      {outcome && (
        <MessageCard
          message={outcome.message}
          extra={
            'at' in outcome && outcome.at ? (
              <p className="mt-1 text-sm">
                Last updated {formatDateTime(outcome.at)}.
              </p>
            ) : null
          }
        >
          <PrimaryButton onClick={scanAgain} className="min-h-12">
            {locked ? 'OK' : 'Scan again'}
          </PrimaryButton>
        </MessageCard>
      )}
    </section>
  );
}
