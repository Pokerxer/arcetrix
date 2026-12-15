// @vitest-environment jsdom
// QA acceptance (06-acceptance-tests.md) — C2-05 and C3-07 rendered in the admin
// variant table. Fictional fixture; the API is mocked (no network).
import React from 'react';
import { render, screen, cleanup, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VariantRow } from './types';

const variants = vi.fn();
vi.mock('./api', () => ({
  pickupAdminApi: {
    overview: vi.fn(async () => ({ vendor: { enabled: true, enabledBranchCount: 1, branchCount: 2 }, branches: [{ shopId: 'shop-wuse2', name: 'Wuse 2' }] })),
    variants: (...args: unknown[]) => variants(...args),
    setApproval: vi.fn(),
  },
}));
vi.mock('@/hooks/use-authorization', () => ({
  useAuthorization: () => ({ user: { token: 'tok' }, role: 'super_admin', isLoading: false }),
}));
vi.mock('@/app/shared/ecommerce/tenant/use-tenant-record', () => ({
  useTenantRecord: () => ({ tenant: { name: 'Harbourline Wines' } }),
}));
vi.mock('@/app/shared/page-header', () => ({
  default: ({ title, children }: { title: string; children?: React.ReactNode }) => (
    <header><h1>{title}</h1>{children}</header>
  ),
}));
vi.mock('./pricing-drawer', () => ({ default: () => null }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import VariantApprovalsView from './variant-approvals-view'; // vi.mock above is hoisted, so this gets the mocks

const row = (over: Partial<VariantRow>): VariantRow => ({
  variantKey: 'sp1:s75:1',
  subProductId: 'sp1',
  sizeId: 's75',
  packQty: 1,
  productName: 'Harbourline Reserve Shiraz',
  sizeLabel: '75cl',
  packLabel: 'Single',
  posPriceMinor: 2000000,
  shelf: null,
  pickupPriceMinor: 2000000,
  vendorPayoutMinor: 1850000,
  feeEstimateMinor: 30000,
  marginMinor: 120000,
  commissionMinor: 150000,
  cappedByShelf: false,
  agreement: null,
  stock: 20,
  approval: 'approved',
  eligible: true,
  reasons: [],
  ...over,
});

const V1 = row({});
const V2 = row({ variantKey: 'sp1:s75:6', packQty: 6, packLabel: 'Pack of 6', approval: 'not_approved', eligible: false, reasons: ['not_approved'], posPriceMinor: null, pickupPriceMinor: null });
const V3 = row({ variantKey: 'sp1:sMag:1', sizeId: 'sMag', sizeLabel: '1.5L Magnum', approval: 'not_approved', eligible: false, reasons: ['not_approved'], pickupPriceMinor: null });

const rowFor = (variant: string) => {
  const cell = screen.getByText((_, el) => el?.tagName === 'TD' && el.textContent === variant);
  return cell.closest('tr') as HTMLTableRowElement;
};
const cellUnder = (tr: HTMLTableRowElement, header: string) => {
  const headers = Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent);
  return tr.children[headers.indexOf(header)] as HTMLElement;
};

afterEach(() => { cleanup(); variants.mockReset(); });

describe('C2-05: only the approved variant shows Approved', () => {
  it('V1 shows Approved + Eligible; V2 (6-pack) and V3 (magnum) show Not approved', async () => {
    variants.mockResolvedValue({ rows: [V1, V2, V3], total: 3, page: 1, limit: 50 });
    render(<VariantApprovalsView tenantId="tenant-1" shopId="shop-wuse2" />);
    await screen.findByText('75cl Pack of 6');
    const r1 = rowFor('75cl Single');
    const r2 = rowFor('75cl Pack of 6');
    const r3 = rowFor('1.5L Magnum Single');
    expect(within(cellUnder(r1, 'Approval')).getByText('Approved')).toBeTruthy();
    expect(within(cellUnder(r1, 'Eligibility')).getByText('Eligible')).toBeTruthy();
    for (const r of [r2, r3]) {
      expect(within(cellUnder(r, 'Approval')).getByText('Not approved')).toBeTruthy();
      expect(within(cellUnder(r, 'Approval')).queryByText('Approved')).toBeNull();
      expect(within(cellUnder(r, 'Actions')).getByRole('button', { name: 'Approve' })).toBeTruthy();
    }
    // (the filter bar also has an "Approved" filter button — count table cells only)
    expect(within(document.querySelector('tbody') as HTMLElement).getAllByText('Approved')).toHaveLength(1);
  });
});

describe('C3-07: approved but ineligible keeps "Approved" and shows a dynamic badge with the reason', () => {
  it('V1 ineligible for margin → Approved + "Approved but ineligible" + "Margin below minimum"', async () => {
    variants.mockResolvedValue({ rows: [row({ eligible: false, reasons: ['margin_below_min'], marginMinor: 21500 })], total: 1, page: 1, limit: 50 });
    render(<VariantApprovalsView tenantId="tenant-1" shopId="shop-wuse2" />);
    await screen.findByText('Approved but ineligible');
    const r1 = rowFor('75cl Single');
    expect(within(cellUnder(r1, 'Approval')).getByText('Approved')).toBeTruthy();
    const elig = cellUnder(r1, 'Eligibility');
    expect(within(elig).getByText('Approved but ineligible')).toBeTruthy();
    expect(within(elig).getByText('Margin below minimum')).toBeTruthy();
    // the explanatory notice appears because an approved row is ineligible
    expect(screen.getByText(/Ineligible variants are hidden from checkout only for that item/)).toBeTruthy();
  });

  it('a not-approved row never shows reason badges (approval ≠ eligibility)', async () => {
    variants.mockResolvedValue({ rows: [V2], total: 1, page: 1, limit: 50 });
    render(<VariantApprovalsView tenantId="tenant-1" shopId="shop-wuse2" />);
    await screen.findByText('75cl Pack of 6');
    const elig = cellUnder(rowFor('75cl Pack of 6'), 'Eligibility');
    expect(elig.textContent).toBe('Not approved');
  });
});
