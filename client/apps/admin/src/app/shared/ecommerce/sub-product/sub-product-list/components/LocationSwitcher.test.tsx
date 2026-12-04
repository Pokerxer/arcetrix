// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LocationSwitcher from './LocationSwitcher';
import { warehouseService } from '@/services/warehouse.service';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('offers All locations plus each active location and reports the choice', async () => {
  const get = vi.spyOn(warehouseService, 'getWarehouses').mockResolvedValue({
    success: true, data: [{ _id: 'a'.repeat(24), name: 'Wuse' }, { _id: 'b'.repeat(24), name: 'Maitama' }] as any,
  });
  const onChange = vi.fn();
  render(<LocationSwitcher token="t" value="" onChange={onChange} />);
  const select = await screen.findByLabelText('Stock location');
  await screen.findByRole('option', { name: 'Maitama' });
  expect(get).toHaveBeenCalledWith('t', { isActive: true });
  expect([...(select as HTMLSelectElement).options].map(o => o.text)).toEqual(['All locations', 'Wuse', 'Maitama']);
  fireEvent.change(select, { target: { value: 'b'.repeat(24) } });
  expect(onChange).toHaveBeenCalledWith('b'.repeat(24));
});

it('falls back to All locations when the remembered location no longer exists', async () => {
  vi.spyOn(warehouseService, 'getWarehouses').mockResolvedValue({ success: true, data: [{ _id: 'a'.repeat(24), name: 'Wuse' }] as any });
  const onChange = vi.fn();
  render(<LocationSwitcher token="t" value={'c'.repeat(24)} onChange={onChange} />);
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(''));
  expect(screen.queryByLabelText('Stock location')).toBeNull();
});
