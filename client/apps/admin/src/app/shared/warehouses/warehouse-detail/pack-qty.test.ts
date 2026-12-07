import { describe, expect, it } from 'vitest';
import { packSizeOf, packsOf, unitsWithPacks } from './pack-qty';

describe('pack quantities', () => {
  it('shows whole packs and the remainder', () => {
    expect(packsOf(528, 12)).toBe('44 packs');
    expect(packsOf(18, 12)).toBe('1 pack + 6');
    expect(packsOf(12, 12)).toBe('1 pack');
    expect(unitsWithPacks(528, 12)).toBe('528 · 44 packs');
  });

  it('shows plain units without a real pack size or a full pack', () => {
    expect(packsOf(18, undefined)).toBeNull();
    expect(packsOf(18, 1)).toBeNull();
    expect(packsOf(5, 6)).toBeNull();
    expect(packsOf(-6, 6)).toBeNull();
    expect(unitsWithPacks(18, 1)).toBe('18');
    expect(packSizeOf(6.9)).toBe(6);
    expect(packSizeOf(0)).toBeNull();
  });
});
