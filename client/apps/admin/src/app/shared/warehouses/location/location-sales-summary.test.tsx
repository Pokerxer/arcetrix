// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { posApi } from '@/app/shared/point-of-sale/api';
import LocationSalesSummary from './location-sales-summary';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const report = (net: number) => ({
  dateFrom: '2026-11-03', dateTo: '2026-12-02', dailySales: [], topProducts: [],
  totals: {
    sessionCount: 3, totalOrders: 12, voidedOrders: 1, refundOrders: 1, grossRevenue: net + 5000,
    totalDiscounts: 0, totalRefunds: 5000, netRevenue: net, avgOrderValue: 25000,
    paymentTotals: { cash: 100000, card: 150000, bank_transfer: 50000, mobile_money: 0, split: 0, wallet: 0 },
  },
});

it('reports sales and cash across every register at this location, for a date range', async () => {
  const get = vi.spyOn(posApi, 'getReportSummary').mockResolvedValue(report(295000) as never);
  render(<LocationSalesSummary token="t" warehouseId="wuse" today={new Date('2026-12-02T12:00:00')} />);
  expect(await screen.findByText('₦295,000')).toBeTruthy();
  expect(screen.getByText('12')).toBeTruthy();
  expect(screen.getByText('₦100,000')).toBeTruthy(); // cash
  expect(get).toHaveBeenCalledWith('t', { shopId: 'all', warehouse: 'wuse', dateFrom: '2026-11-03', dateTo: '2026-12-02' });

  get.mockResolvedValue(report(1000) as never);
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('t', { shopId: 'all', warehouse: 'wuse', dateFrom: '2026-12-01', dateTo: '2026-12-02' }));
  expect(await screen.findByText('₦1,000')).toBeTruthy();
});

it('says so when the location has no sales in the range', async () => {
  vi.spyOn(posApi, 'getReportSummary').mockResolvedValue({ dateFrom: '', dateTo: '', totals: {}, dailySales: [], topProducts: [] } as never);
  render(<LocationSalesSummary token="t" warehouseId="wuse" today={new Date('2026-12-02T12:00:00')} />);
  expect(await screen.findByText('No POS sales at this location in this period.')).toBeTruthy();
});
