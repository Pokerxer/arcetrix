// Money (integer kobo → ₦), countdown and pickup-window formatting. Pure.

/** ₦20,000 — kobo shown only when non-zero (₦20,000.50). Invalid input → "—". */
export function formatMinor(minor: number | null | undefined): string {
  if (
    typeof minor !== 'number' ||
    !Number.isFinite(minor) ||
    !Number.isInteger(minor)
  )
    return '—';
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const naira = Math.floor(abs / 100);
  const kobo = abs % 100;
  const grouped = naira.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const text = kobo
    ? `${grouped}.${kobo.toString().padStart(2, '0')}`
    : grouped;
  return `${negative ? '-' : ''}₦${text}`;
}

export function remainingMs(
  expiresAt: string | null | undefined,
  now: number
): number {
  if (!expiresAt) return 0;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) ? Math.max(0, t - now) : 0;
}

/** 14:59 / 1:02:03 / 0:00. Rounds UP so "0:00" only shows once really expired. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s.toString().padStart(2, '0');
  return h ? `${h}:${m.toString().padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const pad = (n: number) => n.toString().padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function dayLabel(d: Date, now: Date): string {
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, now)) return 'Today';
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(d, tomorrow)) return 'Tomorrow';
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Today 10:00–19:00" (local time). */
export function formatWindow(
  window: { start: string; end: string } | null | undefined,
  now = new Date()
): string {
  if (!window) return '—';
  const start = new Date(window.start);
  const end = new Date(window.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '—';
  return `${dayLabel(start, now)} ${hhmm(start)}–${hhmm(end)}`;
}

export function formatDateTime(
  iso: string | null | undefined,
  now = new Date()
): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${dayLabel(d, now)} ${hhmm(d)}`;
}

/** Paid order whose window has ended — never shown as a no-show (AC-7.4). */
export function isOverdue(
  window: { end: string } | null | undefined,
  now: number
): boolean {
  if (!window) return false;
  const end = Date.parse(window.end);
  return Number.isFinite(end) && now > end;
}
