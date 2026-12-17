'use client';

// Small presentational atoms for the pickup POS screens. Touch sizing per
// 03 §2: every control ≥48px, the primary action 64px, visible focus ring.

import {
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  PiCheckCircleDuotone,
  PiInfoDuotone,
  PiWarningCircleDuotone,
  PiXCircleDuotone,
} from 'react-icons/pi';
import {
  TONE_CLASSES,
  stateMeta,
  type PickupMessage,
  type Tone,
} from './messages';

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#b20202]/30';

export function StateChip({ state }: { state: string }) {
  const meta = stateMeta(state);
  return <Pill tone={meta.tone}>{meta.label}</Pill>;
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES[tone]}`}
    >
      <ToneIcon tone={tone} />
      {children}
    </span>
  );
}

function ToneIcon({
  tone,
  className = 'h-3.5 w-3.5',
}: {
  tone: Tone;
  className?: string;
}) {
  if (tone === 'success')
    return <PiCheckCircleDuotone aria-hidden className={className} />;
  if (tone === 'danger')
    return <PiXCircleDuotone aria-hidden className={className} />;
  if (tone === 'warning' || tone === 'review')
    return <PiWarningCircleDuotone aria-hidden className={className} />;
  return <PiInfoDuotone aria-hidden className={className} />;
}

export function MessageCard({
  message,
  children,
  extra,
}: {
  message: PickupMessage;
  children?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div
      role={message.tone === 'danger' ? 'alert' : 'status'}
      className={`rounded-2xl border p-4 ${TONE_CLASSES[message.tone]}`}
    >
      <div className="flex items-start gap-3">
        <ToneIcon tone={message.tone} className="mt-0.5 h-6 w-6 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold">{message.title}</p>
          <p className="mt-1 text-sm">{message.body}</p>
          {extra}
        </div>
        {children && (
          <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
        )}
      </div>
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean };

export function PrimaryButton({
  busy,
  disabled,
  className = '',
  children,
  ...rest
}: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`min-h-16 rounded-xl bg-[#b20202] px-6 text-base font-semibold text-white shadow-sm transition hover:bg-[#8f0101] disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600 ${FOCUS} ${className}`}
    >
      {busy ? 'Working…' : children}
    </button>
  );
}

export function SecondaryButton({
  busy,
  disabled,
  className = '',
  children,
  ...rest
}: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`min-h-12 rounded-xl border border-gray-300 bg-white px-4 text-base font-medium text-gray-800 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS} ${className}`}
    >
      {busy ? 'Working…' : children}
    </button>
  );
}

/** Reason printed beside a disabled control (03 conventions: never a silent disable). */
export function DisabledReason({ reason }: { reason?: string }) {
  if (!reason) return null;
  return <p className="mt-1 text-sm text-gray-600">{reason}</p>;
}

/** Ticks every `intervalMs` while mounted (countdowns). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export const focusRing = FOCUS;
