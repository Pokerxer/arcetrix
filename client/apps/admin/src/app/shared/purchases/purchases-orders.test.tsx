// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PurchasesOrders from './purchases-orders';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams({ vendor: 'vendor-1' }),
}));
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { token: 'test-token' } } }),
}));
vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({ tenant: null }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('browses and searches orders from beyond the first API page', async () => {
  const orders = Array.from({ length: 31 }, (_, index) => ({
    _id: String(index),
    poNumber: `PO-${31 - index}`,
    status: 'confirmed',
    type: 'po',
    vendorName: 'Vendor One',
    currency: 'NGN',
    createdAt: new Date(Date.UTC(2026, 10, 31 - index)).toISOString(),
    items: [
      {
        productName: index === 30 ? 'Archive Whisky' : 'Wine',
        quantity: 1,
        unitPrice: 100,
      },
    ],
  }));
  const fetchOrders = vi.fn(async (url: string) => {
    const query = new URL(url).searchParams;
    const page = Number(query.get('page') ?? 1);
    const matching = query.get('vendor') === 'vendor-1' ? orders : [];
    const pageSize = 10;
    return Response.json({
      success: true,
      data: matching.slice((page - 1) * pageSize, page * pageSize),
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(matching.length / pageSize),
        totalCount: matching.length,
      },
    });
  });
  vi.stubGlobal('fetch', fetchOrders);

  render(<PurchasesOrders />);
  expect(await screen.findByText('31 results')).toBeTruthy();
  expect(fetchOrders).toHaveBeenCalledTimes(4);

  const next = screen.getByRole('button', { name: 'Next' });
  next.focus();
  expect(document.activeElement).toBe(next);
  fireEvent.click(next);
  expect(screen.getByText('PO-1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Grid' }));
  expect(screen.getByText('PO-1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.queryByText('PO-1')).toBeNull();

  const search = screen.getByPlaceholderText(/Search PO#/);
  fireEvent.change(search, { target: { value: 'archive whisky' } });
  expect(screen.getByText('1 result')).toBeTruthy();
  expect(screen.getByText('PO-1')).toBeTruthy();

  fireEvent.change(search, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.change(search, { target: { value: 'Vendor One' } });
  expect(screen.getByText('Page 1 of 2')).toBeTruthy();
});
