import { describe, expect, it } from 'vitest';
import {
  allowedActions, cartToEligibilityItems, errorCopy, eligibilityKey, formatMinor, isPickupEnabled,
  normaliseMine, qrSvgDataUri, revisionDiff, selectableBranches, stateMeta, STATE_META,
  type PickupLine, type PickupReservation, type PickupState,
} from './pickupLogic';

const line = (lineId: string, quantity: number, unit: number, extra: Partial<PickupLine> = {}): PickupLine => ({
  lineId, name: `Wine ${lineId}`, sizeLabel: '75cl', packLabel: null, quantity,
  unitPriceMinor: unit, lineTotalMinor: unit * quantity, ...extra,
});

describe('flag gating', () => {
  it('is off unless exactly "true"', () => {
    expect(isPickupEnabled({})).toBe(false);
    expect(isPickupEnabled({ NEXT_PUBLIC_PICKUP_ENABLED: 'false' })).toBe(false);
    expect(isPickupEnabled({ NEXT_PUBLIC_PICKUP_ENABLED: '1' })).toBe(false);
    expect(isPickupEnabled({ NEXT_PUBLIC_PICKUP_ENABLED: 'TRUE' })).toBe(false);
    expect(isPickupEnabled({ NEXT_PUBLIC_PICKUP_ENABLED: 'true' })).toBe(true);
  });
  it('defaults off from the real env', () => {
    expect(isPickupEnabled()).toBe(process.env.NEXT_PUBLIC_PICKUP_ENABLED === 'true');
  });
});

describe('cart → eligibility items', () => {
  it('maps lines with packQty default 1', () => {
    expect(cartToEligibilityItems([
      { selectedSubProductId: 'sp1', selectedSizeId: 'sz1', quantity: 2 },
      { selectedSubProductId: 'sp2', selectedSizeId: 'sz2', quantity: 1, packQty: 6 },
    ])).toEqual([
      { subProductId: 'sp1', sizeId: 'sz1', packQty: 1, quantity: 2 },
      { subProductId: 'sp2', sizeId: 'sz2', packQty: 6, quantity: 1 },
    ]);
  });
  it('returns null for an empty cart or any unidentifiable line (whole basket rule)', () => {
    expect(cartToEligibilityItems([])).toBeNull();
    expect(cartToEligibilityItems([
      { selectedSubProductId: 'sp1', selectedSizeId: 'sz1', quantity: 1 },
      { selectedSubProductId: 'sp2', selectedSizeId: '', quantity: 1 },
    ])).toBeNull();
    expect(cartToEligibilityItems([{ selectedSubProductId: null, selectedSizeId: 'sz', quantity: 1 }])).toBeNull();
  });
  it('clamps bad quantities and packs to 1', () => {
    expect(cartToEligibilityItems([{ selectedSubProductId: 'a', selectedSizeId: 'b', quantity: 0, packQty: Number.NaN }]))
      .toEqual([{ subProductId: 'a', sizeId: 'b', packQty: 1, quantity: 1 }]);
    expect(cartToEligibilityItems([{ selectedSubProductId: 'a', selectedSizeId: 'b', quantity: 2.7 }]))
      .toEqual([{ subProductId: 'a', sizeId: 'b', packQty: 1, quantity: 2 }]);
  });
  it('key changes with quantity and is empty for null', () => {
    const a = cartToEligibilityItems([{ selectedSubProductId: 'a', selectedSizeId: 'b', quantity: 1 }]);
    const b = cartToEligibilityItems([{ selectedSubProductId: 'a', selectedSizeId: 'b', quantity: 2 }]);
    expect(eligibilityKey(a)).not.toBe(eligibilityKey(b));
    expect(eligibilityKey(null)).toBe('');
  });
});

describe('selectable branches', () => {
  const br = (tenantId: string, shopId: string, totalMinor = 2_000_000) => ({ tenantId, shopId, tenantName: 'T', name: 'Wuse 2', totalMinor });
  it('is empty unless eligible with branches', () => {
    expect(selectableBranches(null)).toEqual([]);
    expect(selectableBranches({ eligible: false, branches: [br('t1', 's1')], ineligibleItems: [] })).toEqual([]);
    expect(selectableBranches({ eligible: true, branches: [], ineligibleItems: [] })).toEqual([]);
  });
  it('drops malformed rows', () => {
    const rows = selectableBranches({ eligible: true, branches: [br('t1', 's1'), br('', 's2'), br('t1', 's3', 10.5), br('t1', 's4', -1)], ineligibleItems: [] });
    expect(rows.map((r) => r.shopId)).toEqual(['s1']);
  });
  it('on a tenant storefront keeps only that tenant', () => {
    const rows = selectableBranches({ eligible: true, branches: [br('t1', 's1'), br('t2', 's2')], ineligibleItems: [] }, 't2');
    expect(rows.map((r) => r.tenantId)).toEqual(['t2']);
  });
});

describe('money', () => {
  it('formats kobo as naira', () => {
    expect(formatMinor(2_000_000)).toMatch(/₦\s?20,000$/);
    expect(formatMinor(2_000_050)).toMatch(/₦\s?20,000\.50$/);
    expect(formatMinor(0)).toMatch(/₦\s?0$/);
    expect(formatMinor(null)).toBe('—');
    expect(formatMinor(Number.NaN)).toBe('—');
  });
});

describe('states and actions', () => {
  const all = Object.keys(STATE_META) as PickupState[];
  it('covers all 12 contract states with a label', () => {
    expect(all.sort()).toEqual([
      'awaiting_payment', 'cancelled', 'collected', 'confirmed_held', 'declined', 'expired_unpaid',
      'handed_over', 'paid', 'paid_uncollected', 'refund_pending', 'refunded', 'reserved_unconfirmed',
    ]);
    for (const s of all) expect(stateMeta(s).label.length).toBeGreaterThan(0);
  });
  it('unknown state is neutral "Status unavailable"', () => {
    expect(stateMeta('weird').label).toBe('Status unavailable');
    expect(stateMeta(undefined).tone).toBe('neutral');
  });
  it('terminal states are declined/cancelled/expired_unpaid/collected/refunded', () => {
    expect(all.filter((s) => STATE_META[s].terminal).sort()).toEqual(['cancelled', 'collected', 'declined', 'expired_unpaid', 'refunded']);
  });
  it('unpaid-free states say nothing was charged', () => {
    for (const s of ['reserved_unconfirmed', 'declined', 'cancelled', 'expired_unpaid'] as const) {
      expect(STATE_META[s].detail).toMatch(/[Nn]othing (has been|was) charged/);
    }
  });
  it('allowed actions per state', () => {
    const act = (state: string, pending = false) => allowedActions({ state, pendingRevision: pending ? { revision: 2, items: [], totalMinor: 0, previousTotalMinor: 0 } : null });
    expect(act('reserved_unconfirmed')).toEqual({ showCode: false, cancel: true, reviewRevision: false });
    expect(act('confirmed_held')).toEqual({ showCode: true, cancel: true, reviewRevision: false });
    expect(act('confirmed_held', true)).toEqual({ showCode: true, cancel: true, reviewRevision: true });
    // Server guards a live payment link with 409 PAYMENT_IN_PROGRESS.
    expect(act('awaiting_payment')).toEqual({ showCode: true, cancel: true, reviewRevision: false });
    expect(act('awaiting_payment', true).reviewRevision).toBe(true);
    // Paid but not yet handed over: code still needed at the till, no cancel.
    expect(act('paid', true)).toEqual({ showCode: true, cancel: false, reviewRevision: false });
    expect(act('paid_uncollected')).toEqual({ showCode: true, cancel: false, reviewRevision: false });
    for (const s of ['handed_over', 'collected', 'declined', 'cancelled', 'expired_unpaid', 'refund_pending', 'refunded']) {
      expect(act(s, true)).toEqual({ showCode: false, cancel: false, reviewRevision: false });
    }
    expect(allowedActions(null)).toEqual({ showCode: false, cancel: false, reviewRevision: false });
  });
});

describe('revision diff', () => {
  const base = { items: [line('a', 2, 2_000_000), line('b', 1, 1_500_000)], totalMinor: 5_500_000 };
  it('null without a pending revision', () => {
    expect(revisionDiff({ ...base, pendingRevision: null })).toBeNull();
  });
  it('shows old vs new total, reduced and removed lines', () => {
    const d = revisionDiff({ ...base, pendingRevision: { revision: 3, items: [line('a', 1, 2_000_000)], totalMinor: 2_000_000, previousTotalMinor: 5_500_000 } });
    expect(d).not.toBeNull();
    expect(d!.revision).toBe(3);
    expect(d!.oldTotalMinor).toBe(5_500_000);
    expect(d!.newTotalMinor).toBe(2_000_000);
    expect(d!.deltaMinor).toBe(-3_500_000);
    expect(d!.lines.map((l) => [l.lineId, l.kind, l.oldQuantity, l.newQuantity])).toEqual([['a', 'reduced', 2, 1], ['b', 'removed', 1, 0]]);
  });
  it('uses previousTotalMinor over the current total and flags price-only changes', () => {
    const d = revisionDiff({ ...base, pendingRevision: { revision: 2, items: [line('a', 2, 1_900_000), line('b', 1, 1_500_000)], totalMinor: 5_300_000, previousTotalMinor: 5_400_000 } });
    expect(d!.oldTotalMinor).toBe(5_400_000);
    expect(d!.lines.find((l) => l.lineId === 'a')!.kind).toBe('changed');
    expect(d!.lines.find((l) => l.lineId === 'b')!.kind).toBe('unchanged');
  });
});

describe('qr svg rendering', () => {
  it('returns a base64 data URI for an svg document', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0h1v1H0z"/></svg>';
    const uri = qrSvgDataUri(svg)!;
    expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(atob(uri.split(',')[1])).toBe(svg);
    expect(qrSvgDataUri(`<?xml version="1.0"?>\n${svg}`)).not.toBeNull();
  });
  it('rejects non-svg payloads', () => {
    expect(qrSvgDataUri('')).toBeNull();
    expect(qrSvgDataUri(null)).toBeNull();
    expect(qrSvgDataUri('<script>alert(1)</script>')).toBeNull();
    expect(qrSvgDataUri('<svg><g/>')).toBeNull();
    expect(qrSvgDataUri('<svgx></svgx>')).toBeNull();
  });
});

describe('my reservations list', () => {
  const r = (id: string, createdAt: string) => ({ id, createdAt } as unknown as PickupReservation);
  it('keeps the server order of a bare array, drops rows without id', () => {
    expect(normaliseMine([r('b', '2026-12-10'), r('a', '2026-12-01'), { id: '' }]).map((x) => x.id)).toEqual(['b', 'a']);
    expect(normaliseMine({ reservations: [r('x', '2026-12-01')] })).toEqual([]);
    expect(normaliseMine(null)).toEqual([]);
    expect(normaliseMine({ foo: 1 })).toEqual([]);
  });
});

describe('error copy (real backend codes)', () => {
  it('maps every customer-facing code to plain copy', () => {
    expect(errorCopy('PICKUP_NOT_ELIGIBLE')).toMatch(/no longer available.*delivery/);
    expect(errorCopy('PAYMENT_IN_PROGRESS')).toMatch(/payment is in progress/);
    expect(errorCopy('INVALID_STATE')).toMatch(/Refresh/);
    expect(errorCopy('NOT_FOUND')).toMatch(/could not find/);
    expect(errorCopy('PICKUP_CODES_NOT_CONFIGURED')).toMatch(/pickup code/);
    expect(errorCopy('RATE_LIMITED')).toMatch(/Too many requests/);
  });
  it('falls back to a short server message, else generic', () => {
    expect(errorCopy('OTHER', 'Line 1 repeats an earlier line')).toBe('Line 1 repeats an earlier line');
    expect(errorCopy(undefined, 'x'.repeat(300))).toBe('Something went wrong. Please try again.');
  });
});
