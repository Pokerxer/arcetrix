// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { warehouseFixture } from '@/test/warehouse-fixture';
vi.mock('../../purchases/purchases-fonts', () => ({ fraunces: { className: 'font-serif' } }));
import LocationAnalysis from './index';
import { warehouseService } from '@/services/warehouse.service';
import WarehouseAnalysis from '../warehouse-analysis';
import ProfitAnalysis from './profit-analysis';
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { token: 't' } }, status: 'authenticated' }),
}));
vi.mock('@/services/warehouse.service', () => ({
  warehouseService: { getWarehouseById: vi.fn() },
}));
vi.mock('../warehouse-analysis', () => ({
  default: vi.fn(({ warehouseId }: { warehouseId: string }) => <div>Stock scope {warehouseId}</div>),
}));
vi.mock('./history-panel', () => ({
  default: ({ warehouseId, tab }: { warehouseId: string; tab: string }) => (
    <div>
      History scope {warehouseId} {tab}
    </div>
  ),
}));
vi.mock('./profit-analysis', () => ({
  default: vi.fn(({ warehouseId }: { warehouseId: string }) => <div>Profit scope {warehouseId}</div>),
}));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', window.location.pathname);
  vi.clearAllMocks();
});
it('opens profit first and loads stock only when selected within the same workspace', async () => {
  vi.mocked(warehouseService.getWarehouseById).mockResolvedValue({
    success: true,
    data: warehouseFixture({ name: 'Main depot', code: 'MAIN' }),
  });
  render(<LocationAnalysis warehouseId="one" />);
  const panel = await screen.findByRole('tabpanel', { name: 'Stock & profit' });
  const workspace = within(panel);
  const profit = workspace.getByRole('tabpanel', { name: 'Profit & tax' });
  const profitReport = within(profit).getByText('Profit scope one');
  const reportTabs = within(workspace.getByRole('tablist', { name: 'Warehouse reports' }));
  const [firstTab, secondTab] = reportTabs.getAllByRole('tab');
  expect(firstTab).toBe(reportTabs.getByRole('tab', { name: 'Profit & tax' }));
  expect(secondTab).toBe(reportTabs.getByRole('tab', { name: 'Current stock' }));
  expect(firstTab.getAttribute('aria-selected')).toBe('true');
  expect(workspace.queryByRole('tabpanel', { name: 'Current stock' })).toBeNull();
  expect(WarehouseAnalysis).not.toHaveBeenCalled();

  fireEvent.click(secondTab);
  const stock = workspace.getByRole('tabpanel', { name: 'Current stock' });
  expect(within(stock).getByText('Stock scope one')).toBeTruthy();
  expect(workspace.queryByRole('tabpanel', { name: 'Profit & tax' })).toBeNull();
  expect(within(profit).getByText('Profit scope one')).toBe(profitReport);
  expect(window.location.hash).toBe('#stock-analysis');
});
it('retains the separate history tabs and warehouse detail link', async () => {
  vi.mocked(warehouseService.getWarehouseById).mockResolvedValue({
    success: true,
    data: warehouseFixture({ name: 'Main depot', code: 'MAIN' }),
  });
  render(<LocationAnalysis warehouseId="one" />);
  const warehouseTabs = await screen.findByRole('tablist', { name: 'Warehouse analysis' });
  expect(within(warehouseTabs).getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'Stock & profit', 'Purchases', 'Transfers', 'Stock history',
  ]);
  expect(screen.getByRole('link', { name: /Back to warehouse/ }).getAttribute('href')).toBe(
    '/warehouses/one',
  );
  for (const [label, kind] of [
    ['Purchases', 'purchases'],
    ['Transfers', 'transfers'],
    ['Stock history', 'movements'],
  ]) {
    fireEvent.click(screen.getByRole('tab', { name: label }));
    expect(screen.getByText(`History scope one ${kind}`)).toBeTruthy();
  }
  expect(warehouseService.getWarehouseById).toHaveBeenCalledWith('one', 't');
});
it('does not mount stock or history when the warehouse is unavailable', async () => {
  vi.mocked(warehouseService.getWarehouseById).mockRejectedValue(new Error('Warehouse not found'));
  render(<LocationAnalysis warehouseId="foreign" />);
  await screen.findByRole('alert');
  expect(screen.queryByRole('tablist')).toBeNull();
  expect(WarehouseAnalysis).not.toHaveBeenCalled();
  expect(ProfitAnalysis).not.toHaveBeenCalled();
  vi.mocked(warehouseService.getWarehouseById).mockResolvedValue({
    success: true,
    data: warehouseFixture({ name: 'Recovered', code: 'R' }),
  });
  fireEvent.click(screen.getByText('Retry'));
  await waitFor(() => expect(screen.getByText('Profit scope foreign')).toBeTruthy());
});
it('keeps report arrow navigation manual and activates the focused tab by keyboard', async () => {
  vi.mocked(warehouseService.getWarehouseById).mockResolvedValue({
    success: true,
    data: warehouseFixture({ name: 'Main', code: 'M' }),
  });
  render(<LocationAnalysis warehouseId="one" />);
  const stock = await screen.findByRole('tab', { name: 'Current stock' });
  const profit = screen.getByRole('tab', { name: 'Profit & tax' });
  profit.focus();
  fireEvent.keyDown(profit, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(stock);
  expect(profit.getAttribute('aria-selected')).toBe('true');
  expect(WarehouseAnalysis).not.toHaveBeenCalled();

  fireEvent.keyDown(stock, { key: 'Enter' });
  expect(stock.getAttribute('aria-selected')).toBe('true');
  expect(window.location.hash).toBe('#stock-analysis');
  expect(screen.getByText('Stock scope one')).toBeTruthy();

  fireEvent.keyDown(stock, { key: 'Home' });
  expect(document.activeElement).toBe(profit);
  expect(stock.getAttribute('aria-selected')).toBe('true');
  fireEvent.keyDown(profit, { key: ' ' });
  expect(profit.getAttribute('aria-selected')).toBe('true');
  expect(window.location.hash).toBe('#profit-analysis');

  fireEvent.keyDown(profit, { key: 'End' });
  expect(document.activeElement).toBe(stock);
  expect(profit.getAttribute('aria-selected')).toBe('true');
});
it('supports keyboard navigation of warehouse tabs and preserves the active report and both visited reports', async () => {
  vi.mocked(warehouseService.getWarehouseById).mockResolvedValue({
    success: true,
    data: warehouseFixture({ name: 'Main', code: 'M' }),
  });
  render(<LocationAnalysis warehouseId="one" />);
  const profitReport = await screen.findByText('Profit scope one');
  fireEvent.click(screen.getByRole('tab', { name: 'Current stock' }));
  const stockReport = screen.getByText('Stock scope one');
  fireEvent.click(screen.getByRole('tab', { name: 'Profit & tax' }));
  const reportsTab = screen.getByRole('tab', { name: 'Stock & profit' });
  reportsTab.focus();
  fireEvent.keyDown(reportsTab, { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Purchases' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.queryByRole('tab', { name: 'Current stock' })).toBeNull();
  expect(screen.queryByRole('tab', { name: 'Profit & tax' })).toBeNull();
  expect(screen.getByText('Stock scope one')).toBe(stockReport);
  expect(screen.getByText('Profit scope one')).toBe(profitReport);
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Purchases' }), { key: 'End' });
  expect(screen.getByRole('tab', { name: 'Stock history' }).getAttribute('aria-selected')).toBe(
    'true',
  );
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Stock history' }), { key: 'Home' });
  expect(reportsTab.getAttribute('aria-selected')).toBe('true');
  expect(reportsTab).toBe(document.activeElement);
  expect(screen.getByRole('tab', { name: 'Profit & tax' }).getAttribute('aria-selected')).toBe('true');
  expect(screen.getByText('Stock scope one')).toBe(stockReport);
  expect(screen.getByText('Profit scope one')).toBe(profitReport);
});
it('restores report hash links and uses browser history without remounting either report', async () => {
  window.history.replaceState(null, '', '#stock-analysis');
  vi.mocked(warehouseService.getWarehouseById).mockResolvedValue({
    success: true,
    data: warehouseFixture({ name: 'Main', code: 'M' }),
  });
  render(<LocationAnalysis warehouseId="one" />);
  const stock = await screen.findByRole('tabpanel', { name: 'Current stock' });
  const stockReport = within(stock).getByText('Stock scope one');
  expect(ProfitAnalysis).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('tab', { name: 'Profit & tax' }));
  const profit = screen.getByRole('tabpanel', { name: 'Profit & tax' });
  const profitReport = within(profit).getByText('Profit scope one');
  expect(window.location.hash).toBe('#profit-analysis');

  window.history.back();
  await waitFor(() => {
    expect(window.location.hash).toBe('#stock-analysis');
    expect(screen.getByRole('tabpanel', { name: 'Current stock' })).toBe(stock);
  });
  expect(within(stock).getByText('Stock scope one')).toBe(stockReport);

  window.history.forward();
  await waitFor(() => {
    expect(window.location.hash).toBe('#profit-analysis');
    expect(screen.getByRole('tabpanel', { name: 'Profit & tax' })).toBe(profit);
  });
  expect(within(profit).getByText('Profit scope one')).toBe(profitReport);
});
it('removes the previous warehouse and both reports while the next warehouse is being verified', async () => {
  let resolveNext!: (result: Awaited<ReturnType<typeof warehouseService.getWarehouseById>>) => void;
  vi.mocked(warehouseService.getWarehouseById)
    .mockResolvedValueOnce({
      success: true,
      data: warehouseFixture({ name: 'Main depot', code: 'MAIN' }),
    })
    .mockReturnValueOnce(new Promise((resolve) => {
      resolveNext = resolve;
    }));

  const { rerender } = render(<LocationAnalysis warehouseId="one" />);
  await screen.findByText('Profit scope one');
  fireEvent.click(screen.getByRole('tab', { name: 'Current stock' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Profit & tax' }));
  expect(screen.getByText('Profit scope one')).toBeTruthy();
  vi.mocked(WarehouseAnalysis).mockClear();
  vi.mocked(ProfitAnalysis).mockClear();

  rerender(<LocationAnalysis warehouseId="two" />);
  expect(screen.queryByRole('heading', { name: 'Main depot' })).toBeNull();
  expect(screen.queryByRole('tabpanel')).toBeNull();
  expect(WarehouseAnalysis).not.toHaveBeenCalled();
  expect(ProfitAnalysis).not.toHaveBeenCalled();

  await act(async () => {
    resolveNext({
      success: true,
      data: warehouseFixture({ name: 'New depot', code: 'NEW' }),
    });
  });
  expect(screen.getByRole('heading', { name: 'New depot' })).toBeTruthy();
  expect(screen.getByText('Profit scope two')).toBeTruthy();
  expect(screen.queryByText('Profit scope one')).toBeNull();
  expect(warehouseService.getWarehouseById).toHaveBeenLastCalledWith('two', 't');
});
