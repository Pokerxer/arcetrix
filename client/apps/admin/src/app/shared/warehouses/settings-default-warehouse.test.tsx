// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Warehouse, WarehouseSettings } from '@/services/warehouse.service';
import SettingsWarehouseCards from './settings-warehouse-cards';

const warehouses = [
  { _id: 'first', name: 'Main', isActive: true, isDefault: true },
  { _id: 'second', name: 'Dispatch', isActive: true, isDefault: false },
  { _id: 'old', name: 'Closed', isActive: false, isDefault: false },
] as Warehouse[];

it('shows the effective automatic warehouse and lets the tenant replace an unavailable default', () => {
  const setWhField = vi.fn();
  const wh = { defaultWarehouse: 'old', marketplaceWarehouses: ['second'], lowStockThreshold: 10 } as WarehouseSettings;
  render(<SettingsWarehouseCards wh={wh} warehouses={warehouses} setWhField={setWhField} query="warehouse default" />);

  const picker = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Default warehouse' });
  expect(picker.value).toBe('old');
  expect(screen.getByRole<HTMLOptionElement>('option', { name: 'Unavailable default warehouse' }).disabled).toBe(true);
  expect(screen.queryByRole('option', { name: 'Closed' })).toBeNull();
  expect(screen.getByRole('option', { name: 'Automatic (Main)' })).toBeDefined();
  fireEvent.change(picker, { target: { value: 'second' } });
  expect(setWhField).toHaveBeenLastCalledWith('defaultWarehouse', 'second');
  fireEvent.change(picker, { target: { value: '' } });
  expect(setWhField).toHaveBeenLastCalledWith('defaultWarehouse', '');
});
