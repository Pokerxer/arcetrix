import { expect, test } from 'vitest';
import { locationTabs, parseLocationTab, readyLocationTabs } from './location-tabs';

test('shops get every tab', () => {
  expect(locationTabs('store', 0).map(tab => tab.key))
    .toEqual(['overview', 'stock', 'registers', 'staff', 'transfers', 'purchases', 'sales']);
});

test('a plain warehouse hides Registers and Sales unless a register draws from it', () => {
  expect(locationTabs('warehouse', 0).map(tab => tab.key))
    .toEqual(['overview', 'stock', 'staff', 'transfers', 'purchases']);
  expect(locationTabs('warehouse', 1).map(tab => tab.key)).toContain('sales');
});

test('an unknown or hidden ?tab= falls back to Overview', () => {
  const tabs = locationTabs('warehouse', 0);
  expect(parseLocationTab('staff', tabs)).toBe('staff');
  expect(parseLocationTab('sales', tabs)).toBe('overview');
  expect(parseLocationTab(null, tabs)).toBe('overview');
});

test('no tabs until both the location and its summary have loaded', () => {
  expect(readyLocationTabs(null, true, 0)).toBeNull();
  expect(readyLocationTabs({ type: 'warehouse' }, false, 0)).toBeNull();
  expect(readyLocationTabs({ type: 'warehouse' }, true, 0)?.map(tab => tab.key)).not.toContain('sales');
  expect(readyLocationTabs({ type: 'store' }, true, 0)?.map(tab => tab.key)).toContain('registers');
});
