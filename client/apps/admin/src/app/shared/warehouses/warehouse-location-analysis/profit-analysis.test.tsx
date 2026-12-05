// @vitest-environment jsdom
import {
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
import { posApi } from '../../point-of-sale/api';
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
  },
}));
vi.mock('recharts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ResponsiveContainer: () => null,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
  expect(screen.getByText('Transfer profit')).toBeTruthy();
  const tax = within(
    screen.getByRole('region', { name: 'Warehouse tax summary' })
  );
  expect(
    within(tax.getByRole('row', { name: /Warehouse transfers/ })).getAllByText(
      '₦450.00'
    )
  ).toHaveLength(2);
  expect(
    within(tax.getByRole('row', { name: /Total tax/ })).getByText('₦2,250.00')
  ).toBeTruthy();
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
  expect(screen.getAllByText('Warehouse transfers').length).toBeGreaterThan(1);
  expect(
    screen.getByRole('region', { name: 'Warehouse tax summary' })
  ).toBeTruthy();
  fireEvent.click(
    screen.getByRole('button', { name: /Measure\s*Gross Profit/ })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Tax' }));
  expect(
    screen.getByRole('button', {
      name: 'View transactions for Warehouse transfers',
    }).textContent
  ).toContain('₦450.00');
  fireEvent.click(
    screen.getByRole('button', {
      name: 'View transactions for Warehouse transfers',
    })
  );
  expect(
    screen.getAllByRole('link', { name: 'Open TRF-1' })[0].getAttribute('href')
  ).toBe('/purchases/transfers/transfer-id');
  expect(screen.getByRole('columnheader', { name: 'Tax' })).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Currency'), {
    target: { value: 'USD' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Apply period' }));
  expect(getWarehouseProfitEvents).toHaveBeenLastCalledWith(
    'depot',
    'token',
    expect.objectContaining({ currency: 'USD' }),
    expect.any(AbortSignal)
  );
  await screen.findByRole('button', { name: 'CSV' });
});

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

it('does not retain results from another scope or show zeroes after a failed request', async () => {
  vi.mocked(getWarehouseProfitEvents)
    .mockResolvedValueOnce({ events: [{ ...event, tax: 90000 }] })
    .mockRejectedValueOnce(new Error('Warehouse report unavailable'));
  render(<ProfitAnalysis warehouseId="depot" token="token" />);
  await screen.findByRole('region', { name: 'Warehouse tax summary' });

  fireEvent.change(screen.getByLabelText('Currency'), {
    target: { value: 'USD' },
  });
  expect(screen.getByText(/Showing NGN for/)).toBeTruthy();
  expect(getWarehouseProfitEvents).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Apply period' }));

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
