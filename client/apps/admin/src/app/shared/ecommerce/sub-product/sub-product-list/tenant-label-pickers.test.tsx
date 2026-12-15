// @vitest-environment jsdom
// Admin pickers name NEW document lines with the tenant's own listing name
// (SubProduct.tenantLabel) — spec RESUME-2026-11-17-subproduct-tenant-label,
// "Documents show the tenant name" 2026-12-14, item 2. A stale label (listing
// relinked to another product) is ignored, and no label keeps the platform name.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { activeTenantLabel } from './filtering';
import { mapCatalogueProduct } from '@/app/shared/sales/sales-catalog-data';
import { product } from '@/app/shared/sales/sales-catalog-test-fixtures';
import SalesProductLineSearch from '@/app/shared/sales/product-line-search';
import PurchasesProductLineSearch from '@/app/shared/purchases/purchases-product-line-search';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const labelled = { tenantLabel: 'Our Cab', tenantLabelProduct: 'central' };

test('activeTenantLabel accepts loosely typed API listings', () => {
  const raw: unknown = { ...labelled, product: { _id: 'central' } };
  expect(activeTenantLabel(raw as Parameters<typeof activeTenantLabel>[0])).toBe('Our Cab');
  expect(activeTenantLabel({ tenantLabel: 'Our Cab', tenantLabelProduct: 'old', product: 'central' })).toBe('');
});

test('sales catalogue rows use the tenant label, else the platform name', () => {
  expect(mapCatalogueProduct({ ...product(), ...labelled }).name).toBe('Our Cab');
  expect(mapCatalogueProduct(product()).name).toBe('Cabernet');
  expect(
    mapCatalogueProduct({ ...product(), tenantLabel: 'Our Cab', tenantLabelProduct: 'other' }).name
  ).toBe('Cabernet');
});

const listing = {
  _id: 'cab-listing',
  product: { _id: 'central', name: 'Cabernet' },
  ...labelled,
  sku: 'CAB',
  costPrice: 400,
  sizes: [{ _id: 'cab-75', displayName: '75cl', sku: 'CAB-75', costPrice: 400, sellingPrice: 1000 }],
};

function stubListings(rows: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { subProducts: rows } }),
    })
  );
}

test('sales line search names the new line with the tenant label', async () => {
  stubListings([listing]);
  const onSelect = vi.fn();
  const { container } = render(<SalesProductLineSearch token="t" query="Our" onSelect={onSelect} />);
  const input = container.querySelector('input')!;
  fireEvent.change(input, { target: { value: 'Our' } });
  fireEvent.focus(input);
  fireEvent.mouseDown(await screen.findByText('Our Cab'));
  fireEvent.mouseDown(screen.getByText('75cl'));
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Our Cab – 75cl', subProductId: 'cab-listing' }));
});

test('purchase line search names the new line with the tenant label', async () => {
  stubListings([listing]);
  const onSelect = vi.fn();
  const { container } = render(<PurchasesProductLineSearch token="t" query="Our" onSelect={onSelect} />);
  const input = container.querySelector('input')!;
  fireEvent.change(input, { target: { value: 'Our' } });
  fireEvent.focus(input);
  fireEvent.mouseDown(await screen.findByText('Our Cab'));
  fireEvent.mouseDown(screen.getByText('75cl'));
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ productName: 'Our Cab – 75cl', subProductId: 'cab-listing' }));
});
