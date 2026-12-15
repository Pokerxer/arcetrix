// Display formatters for pickup admin screens. Pure — no React, no env.
// Pickup money is NGN-only integer kobo (RESUME D3), so it never goes through the
// tenant-currency relabelling in `@/lib/currency`.
import type { LooseText } from './types';

const nairaGroup = new Intl.NumberFormat('en-NG', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const nairaWithKobo = new Intl.NumberFormat('en-NG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Integer kobo → "₦20,000" (or "₦20,000.50"). Anything not a safe integer → "—". */
export function formatKobo(minor: number | null | undefined): string {
  if (typeof minor !== 'number' || !Number.isSafeInteger(minor)) return '—';
  const abs = Math.abs(minor);
  const naira = Math.trunc(abs / 100);
  const kobo = abs % 100;
  const body =
    kobo === 0
      ? nairaGroup.format(naira)
      : nairaWithKobo.format(naira + kobo / 100);
  return `${minor < 0 ? '−' : ''}₦${body}`;
}

/**
 * Provider fee: `null` means the provider has not reported it — never show ₦0.
 * `pendingLabel` lets F1 say "fee pending" and other screens say "unknown".
 */
export function formatFee(
  minor: number | null | undefined,
  pendingLabel = 'unknown'
): string {
  if (minor === null || minor === undefined) return pendingLabel;
  return formatKobo(minor);
}

/** Admin text input in naira ("18,500" / "18500.5") → integer kobo, or null when invalid. */
export function nairaInputToKobo(input: string): number | null {
  const cleaned = input.replace(/[₦,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ''] = cleaned.split('.');
  const kobo = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  return Number.isSafeInteger(kobo) ? kobo : null;
}

/** Integer kobo → editable naira string (no symbol, no grouping). */
export function koboToNairaInput(minor: number | null | undefined): string {
  if (typeof minor !== 'number' || !Number.isSafeInteger(minor) || minor < 0)
    return '';
  const kobo = minor % 100;
  const naira = Math.trunc(minor / 100);
  return kobo === 0
    ? String(naira)
    : `${naira}.${String(kobo).padStart(2, '0')}`;
}

const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Africa/Lagos',
});

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateTime.format(date);
}

function textOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(', ');
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    // Common hours row: { day, open, close } / { days, from, to }.
    const day = textOf(record.day ?? record.days ?? record.label);
    const open = textOf(record.open ?? record.from ?? record.opensAt);
    const close = textOf(record.close ?? record.to ?? record.closesAt);
    if (day || open || close)
      return [day, open && close ? `${open}–${close}` : open || close]
        .filter(Boolean)
        .join(' ');
    return Object.values(record).map(textOf).filter(Boolean).join(', ');
  }
  return '';
}

/** Address/hours are not fixed by the contract: accept string, object or array. */
export function formatLooseText(
  value: LooseText,
  empty = '— not set —'
): string {
  const text = textOf(value);
  return text || empty;
}

/** Text the edit form starts from. Strings round-trip; structured values are flattened for display only. */
export function looseTextToInput(value: LooseText): string {
  return textOf(value);
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
