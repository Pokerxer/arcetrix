import { describe, expect, test } from 'vitest';
import { formatFee, formatKobo, formatLooseText, koboToNairaInput, nairaInputToKobo, plural } from './format';

describe('formatKobo', () => {
  test('integer kobo to naira with grouping', () => {
    expect(formatKobo(2000000)).toBe('₦20,000');
    expect(formatKobo(1850050)).toBe('₦18,500.50');
    expect(formatKobo(5)).toBe('₦0.05');
    expect(formatKobo(0)).toBe('₦0');
    expect(formatKobo(-26000)).toBe('−₦260');
  });
  test('non-integer or missing values never render as money', () => {
    expect(formatKobo(null)).toBe('—');
    expect(formatKobo(undefined)).toBe('—');
    expect(formatKobo(12.5)).toBe('—');
    expect(formatKobo(Number.NaN)).toBe('—');
  });
});

describe('formatFee', () => {
  test('null fee is unknown, never zero', () => {
    expect(formatFee(null)).toBe('unknown');
    expect(formatFee(undefined, 'fee pending')).toBe('fee pending');
    expect(formatFee(0)).toBe('₦0');
    expect(formatFee(30000)).toBe('₦300');
  });
});

describe('naira input', () => {
  test('parses to integer kobo', () => {
    expect(nairaInputToKobo('18,500')).toBe(1850000);
    expect(nairaInputToKobo('₦ 18500.5')).toBe(1850050);
    expect(nairaInputToKobo('0.07')).toBe(7);
    expect(nairaInputToKobo('')).toBeNull();
    expect(nairaInputToKobo('12.345')).toBeNull();
    expect(nairaInputToKobo('-5')).toBeNull();
    expect(nairaInputToKobo('abc')).toBeNull();
  });
  test('round-trips through koboToNairaInput', () => {
    expect(koboToNairaInput(1850050)).toBe('18500.50');
    expect(koboToNairaInput(2000000)).toBe('20000');
    expect(koboToNairaInput(null)).toBe('');
    expect(nairaInputToKobo(koboToNairaInput(1234567))).toBe(1234567);
  });
});

describe('formatLooseText', () => {
  test('handles strings, objects, arrays and empties', () => {
    expect(formatLooseText('14 Fictional Cl')).toBe('14 Fictional Cl');
    expect(formatLooseText({ line1: '7 Sample Rd', city: 'Abuja' })).toBe('7 Sample Rd, Abuja');
    expect(formatLooseText([{ day: 'Mon–Sat', open: '10:00', close: '19:00' }])).toBe('Mon–Sat 10:00–19:00');
    expect(formatLooseText(null)).toBe('— not set —');
    expect(formatLooseText('  ', 'none')).toBe('none');
  });
  test('plural', () => {
    expect(plural(1, 'blocker')).toBe('1 blocker');
    expect(plural(3, 'blocker')).toBe('3 blockers');
  });
});
