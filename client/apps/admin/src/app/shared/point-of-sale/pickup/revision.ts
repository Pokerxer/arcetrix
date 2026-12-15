// P5 revision — reduce only. The till may lower quantities or remove lines; it
// can never add items or raise a quantity, and never set a price. The server
// re-checks stock + price and returns the authoritative `pendingRevision` total;
// the estimate here is display-only and labelled as such.

import type { ReservationLine } from './types';

export type RevisionDraft = Record<string, number>;

export type RevisionCheck = {
  ok: boolean;
  errors: string[];
  /** Every line with its new quantity (unchanged lines included). */
  lines: { lineId: string; quantity: number }[];
  changed: boolean;
  estimatedTotalMinor: number;
};

export function initialDraft(items: ReservationLine[]): RevisionDraft {
  return Object.fromEntries(items.map((i) => [i.lineId, i.quantity]));
}

/** Clamp a stepper change into [0, original]. */
export function stepQuantity(
  items: ReservationLine[],
  draft: RevisionDraft,
  lineId: string,
  delta: number
): RevisionDraft {
  const line = items.find((i) => i.lineId === lineId);
  if (!line) return draft;
  const current = draft[lineId] ?? line.quantity;
  const next = Math.min(
    line.quantity,
    Math.max(0, Math.trunc(current + delta))
  );
  return { ...draft, [lineId]: next };
}

export function checkRevision(
  items: ReservationLine[],
  draft: RevisionDraft
): RevisionCheck {
  const errors: string[] = [];
  let changed = false;
  let estimatedTotalMinor = 0;
  const lines = items.map((item) => {
    const raw = draft[item.lineId];
    const quantity = raw === undefined ? item.quantity : raw;
    if (!Number.isInteger(quantity) || quantity < 0) {
      errors.push(
        `${item.name}: quantity must be a whole number of 0 or more.`
      );
    } else if (quantity > item.quantity) {
      errors.push(
        `${item.name}: quantity can only go down (reserved ${item.quantity}).`
      );
    }
    if (quantity !== item.quantity) changed = true;
    if (Number.isInteger(quantity) && quantity >= 0)
      estimatedTotalMinor +=
        item.unitPriceMinor * Math.min(quantity, item.quantity);
    return { lineId: item.lineId, quantity };
  });
  for (const lineId of Object.keys(draft)) {
    if (!items.some((i) => i.lineId === lineId))
      errors.push('A line that is not on this order cannot be added.');
  }
  if (lines.every((l) => l.quantity === 0)) {
    errors.push(
      'Removing everything is a cancellation. Use "Customer declines — cancel free" instead.'
    );
  }
  if (!changed) errors.push('Nothing changed yet.');
  return {
    ok: errors.length === 0,
    errors,
    lines,
    changed,
    estimatedTotalMinor,
  };
}
