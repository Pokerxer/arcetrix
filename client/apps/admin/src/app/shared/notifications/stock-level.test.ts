import { describe, expect, it } from 'vitest';
import { isBelowMinimum, isOutOfStock } from './stock-level';
import { statusOf, statusLabels } from './warehouses/warehouse-rules';
import { matchesStatus } from './insights/list-rules';
import type { InsightLine } from '@/services/notificationInsights.service';

const line = (facts: Partial<InsightLine>) =>
  ({ key: 'k', ...facts }) as InsightLine;

describe('shared stock-status rule (same as /warehouses/analysis)', () => {
  it('out means nothing on hand; fully reserved stock is low', () => {
    const reserved = line({ onHand: 6, available: 0, threshold: 2 });
    expect(isOutOfStock(reserved)).toBe(false);
    expect(isBelowMinimum(reserved)).toBe(true);
    expect(statusOf(reserved)).toBe('low');
    expect(matchesStatus(reserved, 'out')).toBe(false);
    expect(matchesStatus(reserved, 'minimum')).toBe(true);

    const empty = line({ onHand: 0, available: 0, threshold: 2 });
    expect(statusOf(empty)).toBe('out');
    expect(matchesStatus(empty, 'out')).toBe(true);
  });

  it('falls back to available when an older response has no onHand', () => {
    expect(isOutOfStock(line({ available: 0 }))).toBe(true);
    expect(isOutOfStock(line({ available: 3 }))).toBe(false);
    expect(isOutOfStock(line({}))).toBe(false);
  });

  it('uses the analysis words', () => {
    expect(statusLabels.out).toBe('Out of Stock');
    expect(statusLabels.low).toBe('Low Stock');
    expect(statusLabels.healthy).toBe('In Stock');
  });
});
