// A2 branch edit form ↔ server shapes (server/services/pickup/admin.js
// validateBranchPatch). Address = {line1, line2, city, state, landmark};
// hours = [{day 0–6, open 'HH:MM', close 'HH:MM'}] with open < close;
// windowMinutes 30–1440. Pure.
import type { HoursRow, PickupAddress, PickupBranch } from './types';

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Display/edit order: Monday first. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const WINDOW_MIN = 30;
export const WINDOW_MAX = 1440;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const FIELD_MAX = 200;

export function formatAddress(
  address: PickupAddress | string | null | undefined,
  empty = '— not set —'
): string {
  if (!address) return empty;
  if (typeof address === 'string') return address.trim() || empty;
  const parts = [
    address.line1,
    address.line2,
    address.landmark,
    address.city,
    address.state,
  ]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);
  return parts.length ? parts.join(', ') : empty;
}

/** "Mon–Sat 10:00–19:00" style; consecutive days with identical times are merged. */
export function formatHours(
  hours: HoursRow[] | null | undefined,
  empty = '— not set —'
): string {
  if (!Array.isArray(hours) || hours.length === 0) return empty;
  const byDay = new Map<number, string>();
  for (const row of hours) {
    if (Number.isInteger(row?.day) && row.day >= 0 && row.day <= 6) {
      const slot = `${row.open}–${row.close}`;
      byDay.set(
        row.day,
        byDay.has(row.day) ? `${byDay.get(row.day)}, ${slot}` : slot
      );
    }
  }
  const groups: { from: number; to: number; slot: string }[] = [];
  for (const day of WEEK_ORDER) {
    const slot = byDay.get(day);
    if (!slot) continue;
    const last = groups[groups.length - 1];
    const lastIndex = last
      ? WEEK_ORDER.indexOf(last.to as (typeof WEEK_ORDER)[number])
      : -2;
    if (last && last.slot === slot && WEEK_ORDER.indexOf(day) === lastIndex + 1)
      last.to = day;
    else groups.push({ from: day, to: day, slot });
  }
  if (!groups.length) return empty;
  return groups
    .map(
      (g) =>
        `${g.from === g.to ? DAY_SHORT[g.from] : `${DAY_SHORT[g.from]}–${DAY_SHORT[g.to]}`} ${g.slot}`
    )
    .join('; ');
}

export interface AddressForm {
  line1: string;
  line2: string;
  city: string;
  state: string;
  landmark: string;
}

export interface DayHoursForm {
  day: number;
  open: string;
  close: string;
}

export interface BranchForm {
  address: AddressForm;
  /** One entry per day in WEEK_ORDER; blank open+close = closed that day. */
  hours: DayHoursForm[];
  instructions: string;
  windowMinutes: string;
}

export function branchToForm(
  branch: Pick<
    PickupBranch,
    'address' | 'hours' | 'instructions' | 'windowMinutes'
  >
): BranchForm {
  const a = branch.address;
  const address: AddressForm =
    typeof a === 'string'
      ? { line1: a, line2: '', city: '', state: '', landmark: '' }
      : {
          line1: a?.line1 ?? '',
          line2: a?.line2 ?? '',
          city: a?.city ?? '',
          state: a?.state ?? '',
          landmark: a?.landmark ?? '',
        };
  const first = new Map<number, HoursRow>();
  for (const row of branch.hours ?? [])
    if (!first.has(row.day)) first.set(row.day, row);
  return {
    address,
    hours: WEEK_ORDER.map((day) => ({
      day,
      open: first.get(day)?.open ?? '',
      close: first.get(day)?.close ?? '',
    })),
    instructions: branch.instructions ?? '',
    windowMinutes: branch.windowMinutes ? String(branch.windowMinutes) : '',
  };
}

export type BranchPatch = {
  address: PickupAddress;
  hours: HoursRow[];
  instructions: string;
  windowMinutes?: number;
};

export type BranchFormResult =
  { ok: true; patch: BranchPatch } | { ok: false; errors: string[] };

export function buildBranchPatch(form: BranchForm): BranchFormResult {
  const errors: string[] = [];
  const address: PickupAddress = {
    line1: form.address.line1.trim(),
    line2: form.address.line2.trim(),
    city: form.address.city.trim(),
    state: form.address.state.trim(),
    landmark: form.address.landmark.trim(),
  };
  for (const [key, value] of Object.entries(address)) {
    if ((value as string).length > FIELD_MAX)
      errors.push(`Address ${key} must be ${FIELD_MAX} characters or fewer.`);
  }
  const hours: HoursRow[] = [];
  for (const row of form.hours) {
    const open = row.open.trim();
    const close = row.close.trim();
    if (!open && !close) continue;
    const name = DAY_NAMES[row.day] ?? `Day ${row.day}`;
    if (!HHMM.test(open) || !HHMM.test(close))
      errors.push(`${name}: enter both opening and closing times as HH:MM.`);
    else if (open >= close)
      errors.push(`${name}: closing time must be after opening time.`);
    else hours.push({ day: row.day, open, close });
  }
  if (form.instructions.trim().length > 1000)
    errors.push('Instructions must be 1000 characters or fewer.');
  let windowMinutes: number | undefined;
  const minutes = form.windowMinutes.trim();
  if (minutes) {
    if (
      !/^\d+$/.test(minutes) ||
      Number(minutes) < WINDOW_MIN ||
      Number(minutes) > WINDOW_MAX
    )
      errors.push(
        `Pickup window must be a whole number of minutes from ${WINDOW_MIN} to ${WINDOW_MAX}.`
      );
    else windowMinutes = Number(minutes);
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    patch: {
      address,
      hours,
      instructions: form.instructions.trim(),
      ...(windowMinutes !== undefined ? { windowMinutes } : {}),
    },
  };
}

/** The server clears address verification when any address field changes. */
export function addressChanged(
  before: PickupAddress | string | null | undefined,
  after: PickupAddress
): boolean {
  const prev: Partial<PickupAddress> =
    typeof before === 'string' ? { line1: before } : (before ?? {});
  return (['line1', 'line2', 'city', 'state', 'landmark'] as const).some(
    (key) => (prev[key] ?? '').trim() !== (after[key] ?? '').trim()
  );
}

/** Verify-address needs street, city and state saved first (server ADDRESS_MISSING). */
export function canVerifyAddress(
  address: PickupAddress | string | null | undefined
): boolean {
  if (!address || typeof address === 'string') return false;
  return !!(
    address.line1?.trim() &&
    address.city?.trim() &&
    address.state?.trim()
  );
}
