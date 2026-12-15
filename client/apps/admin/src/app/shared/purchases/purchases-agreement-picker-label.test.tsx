// @vitest-environment jsdom
// The purchase-agreement product picker names NEW lines with the tenant's own
// listing name (SubProduct.tenantLabel) — spec RESUME-2026-11-17-subproduct-
// tenant-label, "Vendor documents" 2026-12-15. A stale label (listing relinked
// to another product) is ignored; no label keeps the platform name.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

const getProducts = vi.fn();
vi.mock('@/app/shared/point-of-sale/api', () => ({ posApi: { getProducts: (...a: unknown[]) => getProducts(...a) } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));

import { ProductPicker } from './purchases-agreement-create';

afterEach(() => {
  cleanup();
  getProducts.mockReset();
});

const listing = (extra: Record<string, unknown>) => ({
  _id: 'cab-listing',
  product: { _id: 'central', name: 'Cabernet' },
  sku: 'CAB',
  costPrice: 400,
  sellWithoutSizeVariants: true,
  ...extra,
});

async function pick(extra: Record<string, unknown>) {
  getProducts.mockResolvedValue({ products: [listing(extra)] });
  const onSelect = vi.fn();
  render(<ProductPicker value="" token="tok" onSelect={onSelect} />);
  fireEvent.focus(screen.getByPlaceholderText('Search product…'));
  const option = await waitFor(() => screen.getByText('CAB').closest('button')!);
  fireEvent.mouseDown(option);
  return onSelect.mock.calls[0][0];
}

test('a new agreement line takes the tenant label', async () => {
  const p = await pick({ tenantLabel: 'Our Cab', tenantLabelProduct: 'central' });
  expect(p.name).toBe('Our Cab');
  expect(p.subProductId).toBe('cab-listing');
});

test('a stale label is ignored; no label keeps the platform name', async () => {
  expect((await pick({ tenantLabel: 'Our Cab', tenantLabelProduct: 'old' })).name).toBe('Cabernet');
  cleanup();
  expect((await pick({})).name).toBe('Cabernet');
});
