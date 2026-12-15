'use client';
// Small shared atoms for pickup admin screens: state chip, role gate, error
// panel and the reason-required dialog used by every write (A5 included).
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button } from 'rizzui';
import {
  PiCheckCircleBold,
  PiInfoBold,
  PiWarningBold,
  PiXCircleBold,
  PiClockBold,
  PiMagnifyingGlassBold,
} from 'react-icons/pi';
import { useAuthorization } from '@/hooks/use-authorization';
import { isPickupAdminRole, REASON_MAX_LENGTH, validateReason } from './gate';
import { TONE_CLASSES, type ChipMeta, type ChipTone } from './labels';

const TONE_ICON: Record<ChipTone, ReactNode> = {
  neutral: <PiClockBold aria-hidden />,
  warning: <PiWarningBold aria-hidden />,
  info: <PiInfoBold aria-hidden />,
  success: <PiCheckCircleBold aria-hidden />,
  danger: <PiXCircleBold aria-hidden />,
  review: <PiMagnifyingGlassBold aria-hidden />,
};

export function Chip({ meta, title }: { meta: ChipMeta; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES[meta.tone]}`}
    >
      {TONE_ICON[meta.tone]}
      {meta.label}
    </span>
  );
}

/** Platform roles only. Children get the session token. */
export function PickupAdminGate({
  children,
}: {
  children: (token: string) => ReactNode;
}) {
  const { user, role, isLoading } = useAuthorization();
  if (isLoading)
    return <p className="py-10 text-center text-sm text-gray-500">Loading…</p>;
  if (!isPickupAdminRole(role))
    return (
      <p
        role="note"
        className="rounded-xl border bg-white p-6 text-sm text-gray-600"
      >
        Platform admin access required.
      </p>
    );
  if (!user?.token)
    return (
      <p
        role="note"
        className="rounded-xl border bg-white p-6 text-sm text-gray-600"
      >
        Sign in to manage pickup.
      </p>
    );
  return <>{children(user.token)}</>;
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
    >
      <span className="flex items-center gap-2">
        <PiWarningBold aria-hidden /> {message}
      </span>
      {onRetry && (
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export const thClass =
  'px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-gray-400';
export const tdClass = 'px-3 py-3 align-top text-sm text-gray-700';
export const inputClass =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#b20202] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b20202]/30';

/**
 * Modal that collects the required audit reason before a write runs.
 * `onConfirm` resolves → dialog closes; rejects → error shown, dialog stays.
 */
export function ReasonDialog({
  open,
  title,
  confirmLabel,
  tone = 'brand',
  children,
  extraError,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  tone?: 'brand' | 'danger';
  children?: ReactNode;
  /** Inline error rendered above the reason (e.g. server message). */
  extraError?: ReactNode;
  onConfirm: (reason: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fieldId = useId();
  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
      setBusy(false);
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);
  if (!open) return null;
  async function submit() {
    const invalid = validateReason(reason);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Nothing was changed. Try again.'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Cancel"
        disabled={busy}
        onClick={onCancel}
        className="absolute inset-0 cursor-default bg-black/40"
      />
      <form
        className="relative w-full max-w-md space-y-4 rounded-2xl border bg-white p-5 shadow-xl"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h2
          className={`flex items-center gap-2 text-base font-semibold ${tone === 'danger' ? 'text-red-700' : 'text-gray-900'}`}
        >
          {tone === 'danger' && <PiWarningBold aria-hidden />} {title}
        </h2>
        {children && (
          <div className="space-y-2 text-sm text-gray-700">{children}</div>
        )}
        {extraError}
        <div>
          <label
            htmlFor={fieldId}
            className="block text-sm font-medium text-gray-800"
          >
            Reason (required)
          </label>
          <textarea
            id={fieldId}
            autoFocus
            required
            maxLength={REASON_MAX_LENGTH}
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? `${fieldId}-error` : undefined}
            className={`mt-1 ${inputClass}`}
          />
          <p className="mt-1 text-xs text-gray-400">
            Saved in the audit log. {reason.trim().length}/{REASON_MAX_LENGTH}
          </p>
          {error && (
            <p
              id={`${fieldId}-error`}
              role="alert"
              className="mt-1 text-sm text-red-700"
            >
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            isLoading={busy}
            color={tone === 'danger' ? 'danger' : 'primary'}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}
