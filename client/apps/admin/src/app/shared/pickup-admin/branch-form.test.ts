import { describe, expect, test } from 'vitest';
import { addressChanged, branchToForm, buildBranchPatch, canVerifyAddress, formatAddress, formatHours } from './branch-form';

const address = { line1: '14 Fictional Cl', line2: '', city: 'Abuja', state: 'FCT', landmark: 'Opp. park' };

describe('display', () => {
  test('formatAddress joins non-empty parts', () => {
    expect(formatAddress(address)).toBe('14 Fictional Cl, Opp. park, Abuja, FCT');
    expect(formatAddress(null)).toBe('— not set —');
    expect(formatAddress({ line1: '', city: '', state: '' })).toBe('— not set —');
  });
  test('formatHours merges consecutive identical days, Monday first', () => {
    const weekdays = [1, 2, 3, 4, 5, 6].map((day) => ({ day, open: '10:00', close: '19:00' }));
    expect(formatHours(weekdays)).toBe('Mon–Sat 10:00–19:00');
    expect(formatHours([...weekdays, { day: 0, open: '12:00', close: '16:00' }])).toBe('Mon–Sat 10:00–19:00; Sun 12:00–16:00');
    expect(formatHours([{ day: 1, open: '09:00', close: '17:00' }, { day: 3, open: '09:00', close: '17:00' }])).toBe('Mon 09:00–17:00; Wed 09:00–17:00');
    expect(formatHours([])).toBe('— not set —');
  });
});

describe('form ↔ server shapes', () => {
  const branch = { address, hours: [{ day: 1, open: '10:00', close: '19:00' }], instructions: 'Ask at the till', windowMinutes: 120 };
  test('round-trips address, hours and window', () => {
    const form = branchToForm(branch);
    expect(form.hours).toHaveLength(7);
    expect(form.hours[0]).toEqual({ day: 1, open: '10:00', close: '19:00' });
    const built = buildBranchPatch(form);
    expect(built).toEqual({ ok: true, patch: { address, hours: [{ day: 1, open: '10:00', close: '19:00' }], instructions: 'Ask at the till', windowMinutes: 120 } });
  });
  test('blank window is omitted, never null', () => {
    const built = buildBranchPatch({ ...branchToForm(branch), windowMinutes: '' });
    expect(built.ok && 'windowMinutes' in built.patch).toBe(false);
  });
  test('validation matches the server', () => {
    const form = branchToForm(branch);
    const bad = buildBranchPatch({
      ...form,
      windowMinutes: '15',
      hours: form.hours.map((h) => (h.day === 2 ? { ...h, open: '19:00', close: '10:00' } : h.day === 3 ? { ...h, open: '10:00', close: '' } : h)),
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors).toContain('Tuesday: closing time must be after opening time.');
      expect(bad.errors).toContain('Wednesday: enter both opening and closing times as HH:MM.');
      expect(bad.errors.some((e) => /30 to 1440/.test(e))).toBe(true);
    }
  });
  test('address change detection and verify precondition', () => {
    expect(addressChanged(address, { ...address })).toBe(false);
    expect(addressChanged(address, { ...address, city: 'Lagos' })).toBe(true);
    expect(addressChanged(null, address)).toBe(true);
    expect(canVerifyAddress(address)).toBe(true);
    expect(canVerifyAddress({ ...address, state: '' })).toBe(false);
    expect(canVerifyAddress(null)).toBe(false);
  });
});
