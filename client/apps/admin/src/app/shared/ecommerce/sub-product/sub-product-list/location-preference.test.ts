import { beforeEach, afterEach, expect, it, vi } from 'vitest';
const wh1 = 'a'.repeat(24);
const wh2 = 'b'.repeat(24);
import { readLocationPreference, writeLocationPreference } from './location-preference';

// This Node's jsdom exposes no localStorage; an in-memory one stands in.
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    get length() { return store.size; },
  });
});
afterEach(() => vi.unstubAllGlobals());

it('remembers the chosen location per tenant', () => {
  writeLocationPreference('tenantA', wh1);
  writeLocationPreference('tenantB', wh2);
  expect(readLocationPreference('tenantA')).toBe(wh1);
  expect(readLocationPreference('tenantB')).toBe(wh2);
});

it('"All locations" clears the preference', () => {
  writeLocationPreference('tenantA', wh1);
  writeLocationPreference('tenantA', '');
  expect(readLocationPreference('tenantA')).toBe('');
});

it('ignores a stored value that is not a location id, and works without a tenant', () => {
  localStorage.setItem('dh:subproducts:location:tenantA', '{"$ne":1}');
  expect(readLocationPreference('tenantA')).toBe('');
  expect(readLocationPreference(undefined)).toBe('');
  writeLocationPreference(undefined, wh1);
  expect(localStorage.length).toBe(1);
});
