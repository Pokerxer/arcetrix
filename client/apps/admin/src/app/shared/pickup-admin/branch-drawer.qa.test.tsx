// @vitest-environment jsdom
// QA acceptance (06-acceptance-tests.md) — C1-08 and C8-01 rendered, not just logic.
// Fictional fixture (Harbourline Wines / Wuse 2). No network: the API is mocked.
import React from 'react';
import {
  render,
  screen,
  cleanup,
  fireEvent,
  within,
} from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PickupBranch } from './types';

const enableBranch = vi.fn();
const disableBranch = vi.fn();
vi.mock('./api', () => ({
  pickupAdminApi: {
    enableBranch,
    disableBranch,
    verifyAddress: vi.fn(),
    updateBranch: vi.fn(),
  },
}));
vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// Loaded after the mock factories' variables exist (a static import would run the hoisted factory too early).
let BranchDrawer: typeof import('./branch-drawer').default;
beforeAll(async () => { ({ default: BranchDrawer } = await import('./branch-drawer')); });

const ALL_CHECKS = [
  { key: 'vendor_enabled', ok: true, label: 'Vendor switched on for pickup' },
  { key: 'pos_shop', ok: true, label: 'Active named POS shop' },
  { key: 'warehouse', ok: true, label: 'Shop is bound to a stock location' },
  { key: 'address_verified', ok: true, label: 'Pickup address verified' },
  { key: 'hours', ok: true, label: 'Opening hours set' },
  {
    key: 'staff_access',
    ok: true,
    label: 'Explicit POS location access on this shop',
  },
  {
    key: 'payment_provider',
    ok: true,
    label: 'Payment provider configured (test mode)',
  },
  {
    key: 'eligible_variant',
    ok: true,
    label: 'At least one approved, eligible variant',
    detail: '1 eligible',
  },
];

const branch = (over: Partial<PickupBranch> = {}): PickupBranch => ({
  shopId: 'shop-wuse2',
  name: 'Wuse 2',
  warehouseId: 'wh-wuse2',
  enabled: false,
  address: { line1: '12 Fictional Cres', city: 'Abuja', state: 'FCT' },
  addressVerifiedAt: '2026-12-01T10:00:00.000Z',
  hours: [{ day: 1, open: '09:00', close: '18:00' }],
  instructions: 'Ask at the till',
  windowMinutes: 120,
  state: 'setup_needed',
  checks: ALL_CHECKS,
  counts: { approved: 1, eligible: 1 },
  openOrders: { unpaid: 0, paid: 0 },
  ...over,
});

const renderDrawer = (b: PickupBranch, vendorEnabled = true) =>
  render(
    <BranchDrawer
      token="t"
      tenantId="tenant-1"
      tenantName="Harbourline Wines"
      branch={b}
      vendorEnabled={vendorEnabled}
      onClose={() => {}}
      onChanged={() => {}}
    />
  );

afterEach(() => {
  cleanup();
  enableBranch.mockReset();
  disableBranch.mockReset();
});

describe('C1-08: branch drawer with POS not ready', () => {
  it('Enable branch is disabled and every unmet check is listed with its blocker text', () => {
    const failing = {
      staff_access:
        'Give at least one staff member or role a location:pos_sell or location:pos_manage grant on this shop.',
      payment_provider: 'Pickup payments are not configured on the server.',
      eligible_variant:
        'Approve at least one variant whose price, margin and stock checks pass.',
    } as Record<string, string>;
    const checks = ALL_CHECKS.map((c) =>
      failing[c.key] ? { ...c, ok: false, detail: failing[c.key] } : c
    );
    renderDrawer(branch({ checks, counts: { approved: 0, eligible: 0 } }));
    const enable = screen.getByRole('button', { name: /Enable branch/ });
    expect((enable as HTMLButtonElement).disabled).toBe(true);
    // the button is described by the "why" text and the blocker list
    expect(enable.getAttribute('aria-describedby')).toContain(
      'pickup-blockers-shop-wuse2'
    );
    for (const text of Object.values(failing))
      expect(screen.getByText(text)).toBeTruthy();
    expect(screen.getAllByLabelText('Blocker')).toHaveLength(3);
    expect(screen.getAllByLabelText('Passed')).toHaveLength(
      ALL_CHECKS.length - 3
    );
    fireEvent.click(enable);
    expect(screen.queryByText(/Enable pickup at Wuse 2\?/)).toBeNull();
    expect(enableBranch).not.toHaveBeenCalled();
  });

  it('control: with every check passing, Enable branch is enabled and opens the reason dialog', () => {
    renderDrawer(branch());
    const enable = screen.getByRole('button', { name: /Enable branch/ });
    expect((enable as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryAllByLabelText('Blocker')).toHaveLength(0);
    fireEvent.click(enable);
    expect(screen.getByText('Enable pickup at Wuse 2?')).toBeTruthy();
  });

  it('C7-05 (drawer): provider not configured alone blocks Enable', () => {
    const checks = ALL_CHECKS.map((c) =>
      c.key === 'payment_provider'
        ? {
            ...c,
            ok: false,
            detail: 'Pickup payments are not configured on the server.',
          }
        : c
    );
    renderDrawer(branch({ checks }));
    expect(
      (
        screen.getByRole('button', {
          name: /Enable branch/,
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(
      screen.getByText('Pickup payments are not configured on the server.')
    ).toBeTruthy();
  });
});

describe('C8-01: disable confirmation copy', () => {
  it('reads exactly "Stops new reservations. Existing orders remain visible."', () => {
    renderDrawer(
      branch({ enabled: true, state: 'on', openOrders: { unpaid: 2, paid: 1 } })
    );
    fireEvent.click(screen.getByRole('button', { name: 'Disable branch' }));
    expect(screen.getByText('Turn off pickup at Wuse 2?')).toBeTruthy();
    const copy = screen.getByText(
      'Stops new reservations. Existing orders remain visible.',
      { exact: true }
    );
    expect(copy.textContent).toBe(
      'Stops new reservations. Existing orders remain visible.'
    );
    expect(disableBranch).not.toHaveBeenCalled();
  });
});
