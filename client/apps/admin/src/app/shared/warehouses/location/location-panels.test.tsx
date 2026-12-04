// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { posApi } from '@/app/shared/point-of-sale/api';
import { stockTransferService } from '@/services/stockTransfer.service';
import { purchaseOrderService } from '@/services/purchaseOrder.service';
import RegistersPanel from './registers-panel';
import LocationActivity from './location-activity';

vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('adds a register bound to this location', async () => {
  const create = vi.spyOn(posApi, 'createShop').mockResolvedValue({ shop: { _id: 'new' } } as never);
  const onChanged = vi.fn();
  render(<RegistersPanel token="t" warehouseId="wuse" registers={[{ shopId: 'retail', name: 'Retail', mode: 'retail' }]} onChanged={onChanged} />);
  expect(screen.getByText('Retail')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Add register' }));
  fireEvent.change(screen.getByLabelText('Register name'), { target: { value: 'Wuse Bar' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create register' }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(create).toHaveBeenCalledWith('t', { name: 'Wuse Bar', mode: 'retail', warehouse: 'wuse' });
});

it('lists transfers into or out of this location', async () => {
  const list = vi.spyOn(stockTransferService, 'list').mockResolvedValue({
    success: true, pagination: { page: 1, limit: 20, total: 1, pages: 1 },
    data: [{ _id: 'x', transferNumber: 'TR-1', status: 'draft', sourceWarehouse: { _id: 'wuse', name: 'Wuse', code: 'W' }, destinationWarehouse: { _id: 'm', name: 'Maitama', code: 'M' } }],
  } as never);
  render(<LocationActivity kind="transfers" token="t" warehouseId="wuse" registers={[]} />);
  expect(await screen.findByText('TR-1')).toBeTruthy();
  expect(screen.getByText(/Out to Maitama/)).toBeTruthy();
  expect(list).toHaveBeenCalledWith('t', { warehouse: 'wuse', limit: 20 });
});

it('lists purchase orders delivering here', async () => {
  const get = vi.spyOn(purchaseOrderService, 'getPurchaseOrders').mockResolvedValue({
    success: true, data: [{ _id: 'p', poNumber: 'PO-7', status: 'draft', vendorName: 'CBL', items: [{}, {}] }],
  } as never);
  render(<LocationActivity kind="purchases" token="t" warehouseId="wuse" registers={[]} />);
  expect(await screen.findByText('PO-7')).toBeTruthy();
  expect(screen.getByText('CBL · 2 line(s)')).toBeTruthy();
  expect(get).toHaveBeenCalledWith('t', { warehouse: 'wuse', limit: 20 });
});

it('lists POS sales per register at this location', async () => {
  const orders = vi.spyOn(posApi, 'getAllOrders').mockResolvedValue({
    data: [{ _id: 'o', orderNumber: 'POS-9', total: 2500, paymentMethod: 'cash', placedAt: '2026-12-01T10:00:00Z', createdAt: '' }],
    meta: null,
  } as never);
  render(<LocationActivity kind="sales" token="t" warehouseId="wuse"
    registers={[{ shopId: 'retail', name: 'Retail', mode: 'retail' }, { shopId: 'bar', name: 'Wuse Bar', mode: 'retail' }]} />);
  expect(await screen.findByText('POS-9')).toBeTruthy();
  expect(orders).toHaveBeenCalledWith('t', { shopId: 'retail', limit: 20 });
  fireEvent.change(screen.getByLabelText('Register'), { target: { value: 'bar' } });
  await waitFor(() => expect(orders).toHaveBeenLastCalledWith('t', { shopId: 'bar', limit: 20 }));
});
