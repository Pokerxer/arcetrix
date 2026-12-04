import { describe, expect, test } from 'vitest';
import { isDeliveryOverdue, lagosToday, productLineCount, stageCount, walkinLines } from './request-queue-logic';

const blank = { name: '', quantity: '', unit: '', size: '', packaging: '' };

describe('request queue logic', () => {
  test('counts only product lines, not section headings or notes', () => {
    expect(productLineCount({ items: [
      { _id: '1', name: 'Gin', quantity: 2, unit: 'case' },
      { _id: '2', lineType: 'section', name: 'Bar', quantity: 0, unit: '' },
      { _id: '3', lineType: 'note', name: 'Chilled', quantity: 0, unit: '' },
      { _id: '4', lineType: 'product', name: 'Tonic', quantity: 4, unit: 'case' },
    ] })).toBe(2);
    expect(productLineCount({ items: undefined as never })).toBe(0);
  });

  test('uses the Lagos calendar day to decide whether delivery is overdue', () => {
    // 23:30 UTC on 1 Dec is already 2 Dec in Lagos (UTC+1).
    const now = new Date('2026-12-01T23:30:00Z');
    expect(lagosToday(now)).toBe('2026-12-02');
    expect(isDeliveryOverdue({ deliveryDate: '2026-12-01', status: 'sourcing_in_progress' }, now)).toBe(true);
    expect(isDeliveryOverdue({ deliveryDate: '2026-12-02', status: 'sourcing_in_progress' }, now)).toBe(false);
    expect(isDeliveryOverdue({ deliveryDate: '2026-11-01', status: 'delivered' }, now)).toBe(false);
    expect(isDeliveryOverdue({ deliveryDate: '2026-11-01', status: 'cancelled' }, now)).toBe(false);
    expect(isDeliveryOverdue({ deliveryDate: undefined, status: 'submitted' }, now)).toBe(false);
    expect(isDeliveryOverdue({ deliveryDate: 'soon', status: 'submitted' }, now)).toBe(false);
  });

  test('reads the all-requests count for the unfiltered tab', () => {
    expect(stageCount({ all: 9, review: 2 }, '')).toBe(9);
    expect(stageCount({ all: 9, review: 2 }, 'review')).toBe(2);
    expect(stageCount(undefined, 'review')).toBeUndefined();
  });

  test('skips blank walk-in rows and validates partly filled ones', () => {
    expect(walkinLines([blank])).toEqual({ lines: [] });
    expect(walkinLines([{ ...blank, name: ' Gin ', quantity: '3', size: ' 75cl ' }, blank])).toEqual({
      lines: [{ name: 'Gin', quantity: 3, unit: 'unit', size: '75cl' }],
    });
    expect(walkinLines([{ ...blank, quantity: '3' }]).error).toMatch(/product name for line 1/);
    expect(walkinLines([{ ...blank, name: 'Gin' }]).error).toMatch(/whole quantity/);
    expect(walkinLines([{ ...blank, name: 'Gin', quantity: '1.5' }]).error).toMatch(/whole quantity/);
    expect(walkinLines([{ ...blank, name: 'Gin', quantity: '100001' }]).error).toMatch(/whole quantity/);
  });
});
