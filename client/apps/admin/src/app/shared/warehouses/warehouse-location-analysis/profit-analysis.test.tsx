// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  getWarehouseProfitEvents,
  type WarehouseProfitEvent,
} from '@/services/warehouseProfit.service';
import type { AnalysisOrderRow } from '../../point-of-sale/analysis/decode';
import { posApi } from '../../point-of-sale/api';
import POSOrderAnalysis from '../../point-of-sale/pos-order-analysis';
import ProfitAnalysis from './profit-analysis';

vi.mock('@/services/warehouseProfit.service', () => ({
  getWarehouseProfitEvents: vi.fn(),
}));
vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({ tenant: null }),
}));
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { user: { token: 'token' } },
    status: 'authenticated',
  }),
}));
vi.mock('../../point-of-sale/pos-nav-header', () => ({
  default: () => <div>POS navigation</div>,
}));
vi.mock('../../point-of-sale/api', () => ({
  posApi: {
    getOrderAnalysis: vi.fn(),
    getCategories: vi.fn().mockResolvedValue({ categories: [] }),
    getBrands: vi.fn().mockResolvedValue({ brands: [] }),
    getProducts: vi.fn().mockResolvedValue({ products: [] }),
    getProductMeta: vi.fn().mockResolvedValue({ meta: [], total: 0 }),
  },
}));
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: () => null,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

const event: WarehouseProfitEvent = {
  channel: 'transfer',
  documentType: 'transfer',
  documentId: 'transfer-id',
  reference: 'TRF-1',
  product: 'Whisky',
  variant: '70 cl',
  sku: 'WHISKY-70',
  destination: 'Annex',
  date: '2026-12-01T10:00:00.000Z',
  quantity: 1,
  revenue: 1200000,
  cost: 1000000,
};
const sales: WarehouseProfitEvent = {
  ...event,
  channel: 'sale',
  documentType: 'pos',
  documentId: 'pos-id',
  reference: 'POS-1',
  destination: undefined,
  staff: { firstName: 'Ada', lastName: 'Okeke' },
  paymentMethod: 'cash',
  revenue: 2400000,
  cost: 2000000,
};

function openCustomRange() {
  fireEvent.click(screen.getByRole('button', { name: 'Filters and group by' }));
  fireEvent.click(screen.getByRole('button', { name: 'Custom Range' }));
}

async function openTaxBreakdown() {
  const widget = await screen.findByRole('button', { name: /Net tax/ });
  fireEvent.click(widget);
  const sidebar = within(await screen.findByRole('dialog', { name: 'Net tax breakdown' }));
  return within(sidebar.getByRole('region', { name: 'Warehouse tax summary' }));
}

function closeBreakdown() {
  fireEvent.click(screen.getByRole('button', { name: 'Close breakdown' }));
}

it('closes a portalled tax breakdown when report navigation hides profit without refetching', async () => {
  vi.mocked(getWarehouseProfitEvents).mockResolvedValue({
    events: [{ ...event, tax: 90000 }],
  });
  const view = render(<ProfitAnalysis warehouseId="depot" token="token" />);
  await openTaxBreakdown();

  view.rerender(<ProfitAnalysis warehouseId="depot" token="token" active={false} />);
  expect(screen.queryByRole('dialog', { name: 'Net tax breakdown' })).toBeNull();

  view.rerender(<ProfitAnalysis warehouseId="depot" token="token" />);
  expect(screen.getByRole('button', { name: /Net tax/ })).toBeTruthy();
  expect(getWarehouseProfitEvents).toHaveBeenCalledTimes(1);
});

it('shows every summary widget in Graph and Pivot and opens its own breakdown', async () => {
  vi.mocked(getWarehouseProfitEvents).mockResolvedValue({
    events: [{ ...event, tax: 90000 }, sales],
  });
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  const widgets = [
    ['Net Revenue', 'Warehouse transfers', '₦12,000.00'],
    ['Net tax', 'Warehouse transfers', '₦900.00'],
    ['Total Orders', 'Customer sales', '1'],
    ['Avg Order Value', 'Customer sales', '₦24,000.00'],
    ['Items Sold', 'Warehouse transfers', '1'],
    ['Returns & Refunds', 'Customer sales', '₦0.00'],
    ['Discounts Given', 'Customer sales', '₦0.00'],
    ['Gross Profit', 'Warehouse transfers', '₦2,000.00'],
    ['Gratuities', 'Customer sales', '₦0.00'],
    ['Customer sales profit', 'Cash', '₦4,000.00'],
    ['Transfer profit', 'Annex', '₦2,000.00'],
  ];
  await screen.findByRole('button', { name: 'View Net tax breakdown' });
  for (const [label, group, amount] of widgets) {
    fireEvent.click(screen.getByRole('button', { name: `View ${label} breakdown` }));
    const sidebar = within(await screen.findByRole('dialog', { name: `${label} breakdown` }));
    const row = sidebar.getByRole('row', { name: new RegExp(group) });
    expect(within(row).getAllByText(amount).length).toBeGreaterThan(0);
    closeBreakdown();
    expect(screen.queryByRole('dialog')).toBeNull();
  }
  fireEvent.click(screen.getByTitle('Pivot table'));
  const summary = within(screen.getByRole('region', { name: 'Report summary' }));
  for (const [label] of widgets) {
    expect(summary.getByRole('button', { name: `View ${label} breakdown` })).toBeTruthy();
  }
}, 20_000);

it('shows POS receipt tax and voided-order breakdowns by payment method', async () => {
  const receipt: AnalysisOrderRow = {
    _id: 'receipt',
    total: 10750,
    grossRevenue: 10000,
    netSales: 10000,
    returnDeduction: 0,
    totalRefunds: 0,
    salesReturnValue: 0,
    netCollections: 10750,
    tipAmount: 0,
    roundingAmount: 0,
    discountTotal: 0,
    lineDiscountTotal: 0,
    taxAmount: 750,
    paymentMethod: 'cash',
    status: 'paid',
    isVoided: false,
    placedAt: event.date,
    createdAt: event.date,
    splitPayments: [],
  };
  vi.mocked(posApi.getOrderAnalysis).mockResolvedValue({
    data: [
      { order: receipt, lines: [] },
      { order: { ...receipt, _id: 'voided', isVoided: true, paymentMethod: 'card' }, lines: [] },
    ],
    meta: { scanned: 2, included: 2, lines: 0, truncated: false, maxLines: 200, matched: 2, shopId: null },
  });
  render(<POSOrderAnalysis />);
  fireEvent.click(await screen.findByRole('button', { name: 'View Tax Collected breakdown' }));
  const tax = within(await screen.findByRole('dialog', { name: 'Tax Collected breakdown' }));
  expect(within(tax.getByRole('row', { name: /Cash/ })).getByText('₦750.00')).toBeTruthy();
  expect(tax.queryByRole('row', { name: /Card/ })).toBeNull();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'View Voided breakdown' }));
  const voided = within(await screen.findByRole('dialog', { name: 'Voided breakdown' }));
  expect(within(voided.getByRole('row', { name: /Card/ })).getByText('1')).toBeTruthy();
  expect(getWarehouseProfitEvents).not.toHaveBeenCalled();
});

it('loads the past year in Lagos and applies dates and currency from Custom Range', async () => {
  vi.setSystemTime(new Date('2026-12-05T23:30:00Z'));
  const load = vi.mocked(getWarehouseProfitEvents).mockResolvedValue({ events: [event] });
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  await screen.findByRole('region', { name: 'Transfer profit' });
  expect(load).toHaveBeenLastCalledWith('depot', 'token', {
    start: '2025-12-06', end: '2026-12-06', currency: 'NGN',
  }, expect.any(AbortSignal));
  expect(screen.queryByLabelText('Currency')).toBeNull();

  openCustomRange();
  expect((screen.getByLabelText('From') as HTMLInputElement).value).toBe('2025-12-06');
  expect((screen.getByLabelText('To') as HTMLInputElement).value).toBe('2026-12-06');
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-07' } });
  expect((screen.getByRole('button', { name: 'Apply range' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2025-01-01' } });
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-02' } });
  fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'USD' } });
  (screen.getByLabelText('From') as HTMLInputElement).value = '2025-01-02';
  expect(load).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Apply range' }));
  expect(load).toHaveBeenLastCalledWith('depot', 'token', {
    start: '2025-01-02', end: '2026-12-02', currency: 'USD',
  }, expect.any(AbortSignal));
  expect(screen.queryByLabelText('Currency')).toBeNull();
  await screen.findByRole('region', { name: 'Transfer profit' });
  openCustomRange();
  fireEvent.click(screen.getByRole('button', { name: 'Past year' }));
  expect(load).toHaveBeenLastCalledWith('depot', 'token', {
    start: '2025-12-06', end: '2026-12-06', currency: 'USD',
  }, expect.any(AbortSignal));
  await screen.findByRole('region', { name: 'Transfer profit' });
  fireEvent.click(screen.getByRole('button', { name: /edit report range/i }));
  fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'EUR' } });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh current range' }));
  expect(load).toHaveBeenCalledTimes(4);
  expect(load).toHaveBeenLastCalledWith('depot', 'token', {
    start: '2025-12-06', end: '2026-12-06', currency: 'USD',
  }, expect.any(AbortSignal));
}, 15_000);

it('saves and restores the warehouse range and currency with a favorite', async () => {
  const load = vi.mocked(getWarehouseProfitEvents).mockResolvedValue({ events: [] });
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  await screen.findByRole('region', { name: 'Transfer profit' });
  openCustomRange();
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } });
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-02-01' } });
  fireEvent.change(screen.getByLabelText('Currency'), { target: { value: 'GBP' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply range' }));
  await screen.findByRole('region', { name: 'Transfer profit' });
  fireEvent.click(screen.getByRole('button', { name: 'Filters and group by' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save current search' }));
  fireEvent.change(screen.getByPlaceholderText('e.g. This month · Cashier'), { target: { value: 'Early year' } });
  fireEvent.click(screen.getByRole('button', { name: /^Save$/ }));
  fireEvent.click(screen.getByTitle('Clear all filters'));
  expect(load.mock.lastCall?.[2].currency).toBe('NGN');
  fireEvent.click(screen.getByRole('button', { name: /^Early year$/ }));
  expect(load).toHaveBeenLastCalledWith('depot', 'token', {
    start: '2026-01-01', end: '2026-02-01', currency: 'GBP',
  }, expect.any(AbortSignal));
}, 15_000);

it('shows estimated transfer profit and its source cost on the sending warehouse report', async () => {
  vi.mocked(getWarehouseProfitEvents).mockResolvedValue({
    events: [{ ...event, revenue: 11500000, cost: 10000000, tax: 862500, costEstimated: true }],
  });
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  const card = within(await screen.findByRole('region', { name: 'Transfer profit' }));
  expect(card.getByText('₦15,000.00')).toBeTruthy();
  expect(card.getByText(/includes estimated source costs/i)).toBeTruthy();

  fireEvent.click(screen.getByTitle('Pivot table'));
  expect(within(screen.getByRole('region', { name: 'Transfer profit' })).getByText('₦15,000.00')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'View transactions for Warehouse transfers' }));
  const row = screen.getByRole('row', { name: /TRF-1/ });
  expect(within(row).getByText('₦15,000.00')).toBeTruthy();
  fireEvent.click(within(row).getByText('TRF-1'));
  expect(screen.getByRole('columnheader', { name: 'Source cost' })).toBeTruthy();
  expect(screen.getByText('₦100,000.00')).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Gross profit' })).toBeTruthy();
  expect(screen.getAllByText('₦15,000.00').length).toBeGreaterThan(1);
});

it('uses the real POS charts, widgets, pivot exports and drill-down for warehouse activity', async () => {
  vi.mocked(getWarehouseProfitEvents).mockResolvedValue({
    events: [
      { ...event, tax: 90000 },
      { ...sales, tax: 180000 },
      {
        ...event,
        date: '2026-12-02T10:00:00.000Z',
        quantity: -1,
        revenue: -600000,
        cost: -500000,
        tax: -45000,
      },
    ],
  });
  render(
    <ProfitAnalysis
      warehouseId="depot"
      warehouseName="Main depot"
      token="token"
    />
  );
  await screen.findByText('Customer sales profit');
  expect(screen.getByRole('heading', { name: 'Net Revenue by Day' })).toBeTruthy();
  expect(screen.queryByText('Sales source', { exact: true })).toBeNull();
  const filters = screen.getByRole('button', { name: 'Filters and group by' });
  fireEvent.click(filters);
  const filterPanel = within(screen.getByRole('region', { name: 'Report filters' }));
  fireEvent.click(filterPanel.getByRole('button', { name: 'Sales source' }));
  fireEvent.click(filters);
  expect(screen.getByRole('heading', { name: 'Net Revenue by Sales source' })).toBeTruthy();
  expect(screen.getByText('Transfer profit')).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'Warehouse tax summary' })).toBeNull();
  const tax = await openTaxBreakdown();
  expect(
    within(tax.getByRole('row', { name: /Warehouse transfers/ })).getAllByText(
      '₦450.00'
    )
  ).toHaveLength(2);
  expect(
    within(tax.getByRole('row', { name: /Total tax/ })).getByText('₦2,250.00')
  ).toBeTruthy();
  fireEvent.change(tax.getByLabelText('Break down by'), { target: { value: 'destination' } });
  const annex = within(tax.getByRole('row', { name: /Annex/ }));
  expect(annex.getByText('₦900.00')).toBeTruthy();
  expect(annex.getAllByText('₦450.00')).toHaveLength(2);
  closeBreakdown();
  expect(screen.queryByRole('region', { name: 'Warehouse tax summary' })).toBeNull();
  expect(screen.getAllByText('Gross Profit').length).toBeGreaterThan(0);
  expect(screen.getByRole('heading', { name: 'Peak Hours' })).toBeTruthy();
  expect(
    screen.getByRole('heading', { name: 'Order Status Breakdown' })
  ).toBeTruthy();
  expect(screen.getByTitle('Line chart')).toBeTruthy();
  expect(screen.getByTitle('Pie chart')).toBeTruthy();
  expect(screen.queryByText('POS navigation')).toBeNull();
  expect(posApi.getOrderAnalysis).not.toHaveBeenCalled();
  expect(
    screen.getByRole('link', { name: 'Sell to warehouse' }).getAttribute('href')
  ).toContain('sellFrom=depot');

  fireEvent.click(screen.getByTitle('Pivot table'));
  expect(screen.getByRole('button', { name: 'CSV' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Excel' })).toBeTruthy();
  expect(screen.getByTitle('Transpose rows ↔ cols')).toBeTruthy();
  expect(screen.getByText('Warehouse transfers')).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'Warehouse tax summary' })).toBeNull();
  fireEvent.click(
    screen.getByRole('button', { name: /Measure\s*Net Revenue/ })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tax' }));
  expect(screen.queryByRole('region', { name: 'Warehouse tax summary' })).toBeNull();
  await openTaxBreakdown();
  closeBreakdown();
  expect(
    screen.getByRole('button', {
      name: 'View transactions for Warehouse transfers',
    }).textContent
  ).toContain('₦450.00');

  const downloads: Blob[] = [];
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(file: Blob) {
        downloads.push(file);
        return 'blob:warehouse-test-export';
      }
      static revokeObjectURL() {}
    }
  );
  const linkClick = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(() => {});
  try {
    fireEvent.click(screen.getByRole('button', { name: 'CSV' }));
    fireEvent.click(screen.getByRole('button', { name: 'Excel' }));
  } finally {
    linkClick.mockRestore();
  }
  const fileText = (file: Blob) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(file);
    });
  const [csv, excel] = await Promise.all(downloads.map(fileText));
  expect(csv).toContain('Warehouse transfers');
  expect(csv).toContain('₦450.00');
  expect(csv).toContain('₦2,250.00');
  expect(excel).toContain('Warehouse transfers');
  expect(excel).toContain('ss:Type="Number">450.00');
  expect(excel).toContain('ss:Type="Number">2250.00');

  fireEvent.click(
    screen.getByRole('button', {
      name: 'View transactions for Warehouse transfers',
    })
  );
  expect(
    screen.getAllByRole('link', { name: 'Open TRF-1' })[0].getAttribute('href')
  ).toBe('/purchases/transfers/transfer-id');
  expect(screen.getByRole('columnheader', { name: 'Tax' })).toBeTruthy();

  openCustomRange();
  fireEvent.change(screen.getByLabelText('Currency'), {
    target: { value: 'USD' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Apply range' }));
  expect(getWarehouseProfitEvents).toHaveBeenLastCalledWith(
    'depot',
    'token',
    expect.objectContaining({ currency: 'USD' }),
    expect.any(AbortSignal)
  );
  await screen.findByRole('button', { name: 'CSV' });
}, 20_000);

it('shows an API failure and retries within the warehouse scope', async () => {
  vi.mocked(getWarehouseProfitEvents)
    .mockRejectedValueOnce(new Error('Unable to connect'))
    .mockResolvedValue({ events: [event] });
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Unable to connect');
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
  await screen.findByText('Transfer profit');
  expect(getWarehouseProfitEvents).toHaveBeenCalledTimes(2);
});

it('applies category and product search to individual tax lines within a receipt', async () => {
  vi.mocked(getWarehouseProfitEvents).mockResolvedValue({
    events: [
      {
        ...event,
        tax: 90000,
        taxonomy: { categoryId: 'spirits', categoryName: 'Spirits' },
      },
      {
        ...event,
        product: 'Red wine',
        sku: 'WINE-70',
        tax: 45000,
        taxonomy: { categoryId: 'wine', categoryName: 'Wine' },
      },
    ],
  });
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  const tax = await openTaxBreakdown();
  fireEvent.change(tax.getByLabelText('Break down by'), { target: { value: 'product' } });
  expect(within(tax.getByRole('row', { name: /Red wine/ })).getAllByText('₦450.00')).toHaveLength(2);
  const total = () => within(screen.getByRole('row', { name: /Total tax/ }));
  expect(total().getAllByText('₦1,350.00')).toHaveLength(2);
  closeBreakdown();

  const search = screen.getByRole('textbox', { name: 'Search report' });
  fireEvent.focus(search);
  const filters = within(screen.getByRole('region', { name: 'Report filters' }));
  fireEvent.click(filters.getByRole('button', { name: 'Product Category' }));
  fireEvent.click(filters.getByRole('button', { name: 'Spirits' }));
  const filteredTax = await openTaxBreakdown();
  fireEvent.change(filteredTax.getByLabelText('Break down by'), { target: { value: 'product' } });
  expect(total().getAllByText('₦900.00')).toHaveLength(2);
  expect(filteredTax.queryByRole('row', { name: /Red wine/ })).toBeNull();
  closeBreakdown();

  fireEvent.change(search, { target: { value: 'WINE-70' } });
  expect((await openTaxBreakdown()).getByText('No tax activity matches these filters.')).toBeTruthy();
  closeBreakdown();
  fireEvent.change(search, { target: { value: 'WHISKY-70' } });
  await openTaxBreakdown();
  expect(total().getAllByText('₦900.00')).toHaveLength(2);
  expect(getWarehouseProfitEvents).toHaveBeenCalledTimes(1);
});

it('does not retain results from another scope or show zeroes after a failed request', async () => {
  vi.mocked(getWarehouseProfitEvents)
    .mockResolvedValueOnce({ events: [{ ...event, tax: 90000 }] })
    .mockRejectedValueOnce(new Error('Warehouse report unavailable'));
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  await openTaxBreakdown();
  closeBreakdown();

  openCustomRange();
  fireEvent.change(screen.getByLabelText('Currency'), {
    target: { value: 'USD' },
  });
  expect(screen.getByRole('button', { name: /edit report range.*NGN/i })).toBeTruthy();
  expect(getWarehouseProfitEvents).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Apply range' }));

  await screen.findByRole('alert');
  expect(
    screen.queryByRole('region', { name: 'Warehouse tax summary' })
  ).toBeNull();
  expect(screen.queryByText('Transfer profit')).toBeNull();
  expect(getWarehouseProfitEvents).toHaveBeenLastCalledWith(
    'depot',
    'token',
    expect.objectContaining({ currency: 'USD' }),
    expect.any(AbortSignal)
  );
});

it('ignores a late response from a previous warehouse and sign-in', async () => {
  let resolvePrevious!: (value: { events: WarehouseProfitEvent[] }) => void;
  const previous = new Promise<{ events: WarehouseProfitEvent[] }>(
    (resolve) => {
      resolvePrevious = resolve;
    }
  );
  const fetchEvents = vi.mocked(getWarehouseProfitEvents);
  fetchEvents.mockReturnValueOnce(previous).mockResolvedValueOnce({
    events: [{ ...event, tax: 45000 }],
  });
  const view = render(<ProfitAnalysis warehouseId="old" token="old-jwt" />);
  expect(fetchEvents).toHaveBeenCalledTimes(1);
  const originalSignal = fetchEvents.mock.calls[0][3];

  view.rerender(<ProfitAnalysis warehouseId="current" token="new-jwt" />);
  const summary = await openTaxBreakdown();
  expect(summary.getAllByText('₦450.00').length).toBeGreaterThan(0);
  expect(originalSignal?.aborted).toBe(true);
  expect(fetchEvents).toHaveBeenLastCalledWith(
    'current',
    'new-jwt',
    expect.objectContaining({ currency: 'NGN' }),
    expect.any(AbortSignal)
  );

  await act(async () =>
    resolvePrevious({ events: [{ ...event, tax: 77500 }] })
  );
  expect(summary.queryByText('₦775.00')).toBeNull();
  expect(summary.getAllByText('₦450.00').length).toBeGreaterThan(0);
});
