// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

let role = 'tenant_staff';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/purchases',
}));
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { token: 'test-token', role } } }),
}));
vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({ tenant: null }),
}));
vi.mock('@/layouts/hydrogen/app-launcher', () => ({
  LauncherButton: () => null,
}));

import PurchasesOrders from './purchases-orders';
import { purchaseNavItemsForRole } from './purchases-nav-header';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  role = 'tenant_staff';
});

const draftOrder = {
  _id: 'a'.repeat(24),
  poNumber: 'PO-0001',
  status: 'draft',
  type: 'po',
  vendorName: 'Vendor One',
  currency: 'NGN',
  createdAt: new Date(Date.UTC(2026, 10, 30)).toISOString(),
  items: [{ productName: 'Wine', quantity: 1, unitPrice: 100 }],
};
const receivedOrder = {
  ...draftOrder,
  _id: 'b'.repeat(24),
  poNumber: 'PO-0002',
  status: 'received',
  billStatus: 'no',
  invoiceStatus: 'to_invoice',
  arrivalDate: new Date(Date.UTC(2026, 10, 29)).toISOString(),
};

function stubOrders(orders: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        success: true,
        data: orders,
        pagination: { currentPage: 1, totalPages: 1, totalCount: orders.length },
      })
    )
  );
}

describe('purchase orders list — owner-only actions', () => {
  it('hides create, edit, delete and billing for tenant staff', async () => {
    stubOrders([draftOrder, receivedOrder]);
    render(<PurchasesOrders />);
    expect(await screen.findByText('PO-0001')).toBeTruthy();

    expect(screen.queryByRole('link', { name: /new order/i })).toBeNull();
    expect(screen.queryByTitle('Edit')).toBeNull();
    expect(screen.queryByTitle('Delete')).toBeNull();
    expect(screen.queryByTitle('Create Bill')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Outstanding/ })).toBeNull();
    expect(screen.queryByText('Outstanding (To Bill)')).toBeNull();
    // view-only actions remain
    expect(screen.getAllByTitle('View').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^To Receive/ })).toBeTruthy();
  });

  it('keeps create, edit, delete and billing for owners', async () => {
    role = 'tenant_owner';
    stubOrders([draftOrder, receivedOrder]);
    render(<PurchasesOrders />);
    expect(await screen.findByText('PO-0001')).toBeTruthy();

    expect(screen.getByRole('link', { name: /new order/i })).toBeTruthy();
    expect(screen.getByTitle('Edit')).toBeTruthy();
    expect(screen.getByTitle('Delete')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Outstanding/ }));
    const row = (await screen.findByText('PO-0002')).closest('tr') as HTMLElement;
    expect(within(row).getByTitle('Create Bill')).toBeTruthy();
  });

  it('hides the create link in the empty state for staff', async () => {
    stubOrders([]);
    render(<PurchasesOrders />);
    await screen.findAllByText(/no/i);
    expect(screen.queryByRole('link', { name: /create purchase order/i })).toBeNull();
  });
});

describe('purchases nav — staff menu', () => {
  const hrefs = (items: ReturnType<typeof purchaseNavItemsForRole>) =>
    items.flatMap((g) => g.items.map((s) => s.href.split('?')[0]));

  it('offers staff only the pages their grants open', () => {
    const receiver = hrefs(purchaseNavItemsForRole('tenant_staff', ['purchase:receive']));
    expect(receiver.sort()).toEqual(
      ['/purchases', '/purchases', '/purchases/receive', '/purchases/transfers'].sort()
    );
    const viewer = hrefs(purchaseNavItemsForRole('tenant_staff', ['purchase:view']));
    expect(viewer.sort()).toEqual(['/purchases', '/purchases', '/purchases/transfers'].sort());
  });

  it('keeps the full menu for owners', () => {
    const owner = hrefs(purchaseNavItemsForRole('tenant_owner'));
    expect(owner).toContain('/purchases/create');
    expect(owner).toContain('/purchases/bills');
    expect(owner.length).toBeGreaterThan(10);
  });
});
