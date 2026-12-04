// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useBusinessResource } from './business-api';
import type { SourcingWorkspaceData } from './sourcing-types';
import SourcingWorkspace from './sourcing-workspace';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'admin', token: 'admin-signed' } }, status: 'authenticated' }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('saves a manually costed line as available with no supplier offers', async () => {
  const put = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.includes('/suppliers')) return Response.json({ success: true, data: { suppliers: [] } });
    if (url.endsWith('/sourcing')) return Response.json({ success: true, data: {
      editable: true,
      items: [{
        itemId: 'line', requested: { name: 'Tonic', quantity: 2, unit: 'cases' }, marketplaceOffers: [],
        requestedPackSize: 1,
        sourcing: { __v: 0, quotes: [], status: 'sourcing', proposedUnitPrice: 8 },
      }],
    } });
    const body = JSON.parse(String(options.body)) as Record<string, unknown>;
    put(body);
    return Response.json({ success: true, data: { ...body, __v: 1,
      pricing: { allocatedQuantity: 2, landedCost: 16, grossRevenue: 20, netRevenue: 20, grossProfit: 4, belowMinimum: false },
    } });
  }));
  function Harness() {
    const resource = useBusinessResource<SourcingWorkspaceData>('/admin/requests/request/sourcing');
    return <SourcingWorkspace requestId="request" status="under_review" resource={resource} />;
  }
  render(<Harness />);
  await screen.findByText('Tonic');
  expect(screen.queryByRole('button', { name: 'Preview pricing' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Platform Cost (₦)'), { target: { value: '8' } });
  fireEvent.change(screen.getByLabelText('Markup %'), { target: { value: '25' } });
  expect((screen.getByLabelText('Unit Price (₦)') as HTMLInputElement).value).toBe('10');
  expect(screen.queryByRole('button', { name: 'Supplier and pricing settings' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await screen.findByText('Sourcing line saved.');
  expect(put).toHaveBeenCalledWith(expect.objectContaining({
    version: 0, status: 'available', proposedUnitPrice: 10,
    manualUnitCost: 8, quotes: [],
  }));
});

test('prefills cheapest marketplace offers and sends them only when staff save', async () => {
  const offer = {
    tenantId: 'tenant', subProductId: 'listing', sizeId: 'variant', warehouseId: 'warehouse',
    availableQuantity: 3, allocatedQuantity: 2, unitCost: 1200, marketplaceAutomatic: true,
    verifiedAt: '2026-01-01T00:00:00.000Z',
  };
  const put = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.includes('/suppliers')) return Response.json({ success: true, data: { suppliers: [] } });
    if (url.endsWith('/sourcing')) return Response.json({ success: true, data: { editable: true, items: [{
      itemId: 'line', requested: { product: 'product', name: 'Tonic', quantity: 2, unit: 'cases' },
      sourcing: null,
      marketplaceOffers: [{
        tenantId: 'tenant', tenantName: 'Market Drinks', subProductId: 'listing',
        sizes: [{ sizeId: 'variant', displayName: '250 ml', warehouses: [{ warehouseId: 'warehouse', availableStock: 18 }] }],
      }],
      recommendation: { quotes: [offer], allocatedQuantity: 2, status: 'available', proposedUnitPrice: 1500, procurementCost: 2400 },
    }] } });
    const body = JSON.parse(String(options.body)) as Record<string, unknown>;
    put(body);
    return Response.json({ success: true, data: { ...body, __v: 0 } });
  }));
  function Harness() {
    const resource = useBusinessResource<SourcingWorkspaceData>('/admin/requests/request/sourcing');
    return <SourcingWorkspace requestId="request" status="under_review" resource={resource} />;
  }
  render(<Harness />);
  await screen.findByText('Tonic');
  expect(screen.queryByRole('button', { name: 'Find cheapest tenant offers' })).toBeNull();
  expect((screen.getByLabelText('Unit Price (₦)') as HTMLInputElement).value).toBe('1500');
  fireEvent.click(screen.getByRole('button', { name: 'Supplier and pricing settings' }));
  expect(screen.getByText('2 of 2 allocated')).toBeTruthy();
  expect(screen.queryByLabelText('Allocated quantity')).toBeNull();
  expect(put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await screen.findByText('Sourcing line saved.');
  expect(put).toHaveBeenCalledWith(expect.objectContaining({
    version: null, status: 'available', proposedUnitPrice: 1500,
    quotes: [expect.objectContaining(offer)],
  }));
});

test('switches vendor prices and applies per-unit markup to the requested case quantity', async () => {
  const vendorOption = (id: string, proposedUnitPrice: number, unitCost: number) => ({
    tenantName: id === 'first' ? 'First Vendor' : 'Second Vendor',
    sizeName: '750 ml', packagingType: 'bottle', allocatedQuantity: 2, status: 'available', proposedUnitPrice,
    unitsPerRequested: 6, procurementCost: unitCost * 2,
    quotes: [{
      tenantId: id, subProductId: id, sizeId: 'size', warehouseId: 'warehouse',
      availableQuantity: 4, allocatedQuantity: 2, unitCost, marketplaceAutomatic: true,
      unitsPerRequested: 6, packSize: 6, verifiedAt: '2026-01-01T00:00:00.000Z',
    }],
  });
  const push = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.includes('/suppliers')) return Response.json({ success: true, data: { suppliers: [] } });
    if (url.endsWith('/sourcing')) return Response.json({ success: true, data: { editable: true, items: [{
      itemId: 'line', requested: { product: 'product', name: 'Tonic', quantity: 2, unit: 'cases' },
      sourcing: null, marketplaceOffers: [], requestedPackSize: 6,
      vendorOptions: [vendorOption('first', 660, 480), vendorOption('second', 720, 600)],
    }] } });
    if (url.endsWith('/recommendation?quantity=2&packSize=4')) {
      const adjusted = vendorOption('first', 440, 320);
      return Response.json({ success: true, data: { vendorOptions: [{
        ...adjusted, unitsPerRequested: 4,
        quotes: [{ ...adjusted.quotes[0], unitsPerRequested: 4, packSize: 4 }],
      }] } });
    }
    if (url.endsWith('/recommendation?quantity=1')) {
      const reduced = vendorOption('first', 690, 500);
      return Response.json({ success: true, data: { vendorOptions: [{
        ...reduced, status: 'partial', allocatedQuantity: 1,
        quotes: [{ ...reduced.quotes[0], allocatedQuantity: 1 }],
      }] } });
    }
    const body = JSON.parse(String(options.body)) as Record<string, unknown>;
    push(body);
    return Response.json({ success: true, data: { ...body, __v: 0 } });
  }));
  function Harness() {
    return <SourcingWorkspace requestId="request" status="under_review"
      resource={useBusinessResource<SourcingWorkspaceData>('/admin/requests/request/sourcing')} />;
  }
  render(<Harness />);
  const vendor = await screen.findByRole('button', { name: 'Vendor and size for Tonic' });
  fireEvent.click(vendor);
  const first = await screen.findByRole('option', { name: /First Vendor.*750 ml.*bottle.*6 per pack.*₦80.*platform cost/i });
  const unitPrice = screen.getByRole('spinbutton', { name: 'Unit Price (₦)' }) as HTMLInputElement;
  fireEvent.click(first);
  expect(unitPrice.value).toBe('110');
  const units = screen.getByRole('spinbutton', { name: 'Qty' }) as HTMLInputElement;
  expect(units.value).toBe('12');
  fireEvent.change(units, { target: { value: '6' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply quantity' }));
  await waitFor(() => expect(unitPrice.value).toBe('115'));
  expect(units.value).toBe('6');
  expect(screen.getByText('1 case')).toBeTruthy();
  fireEvent.click(vendor);
  fireEvent.click(await screen.findByRole('option', { name: /First Vendor.*750 ml/i }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Pack Size' }), { target: { value: '4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Apply pack size' }));
  await waitFor(() => expect(units.value).toBe('8'));
  expect(unitPrice.value).toBe('110');

  fireEvent.click(vendor);
  fireEvent.click(await screen.findByRole('option', { name: /Second Vendor.*750 ml/i }));
  expect(unitPrice.value).toBe('120');
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Markup %' }), { target: { value: '25' } });
  expect(unitPrice.value).toBe('125');
  fireEvent.click(vendor);
  fireEvent.click(await screen.findByRole('option', { name: 'Manual sourcing' }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Platform Cost (₦)' }), { target: { value: '80' } });
  expect(unitPrice.value).toBe('100');
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await screen.findByText('Sourcing line saved.');
  expect(push).toHaveBeenCalledWith(expect.objectContaining({
    proposedUnitPrice: 600, sellingMarkupPercent: 25, manualUnitCost: 80, manualPackSize: 6, quotes: [],
  }));
});

test.each(['pointer', 'keyboard'])('selects a replacement product and size using %s', async (interaction) => {
  const product = { _id: 'matched-product', name: 'Dry Tonic' };
  const quote = {
    productId: product._id, alternativeName: product.name, alternativeSizeName: '200 ml', tenantId: 'vendor', subProductId: 'listing', sizeId: 'size', warehouseId: 'warehouse',
    availableQuantity: 8, allocatedQuantity: 3, unitCost: 200, marketplaceAutomatic: true,
    verifiedAt: '2026-01-01T00:00:00.000Z', unitsPerRequested: 1,
  };
  const writes: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
    if (url.includes('/suppliers')) return Response.json({ success: true, data: { suppliers: [] } });
    if (url.endsWith('/sourcing')) return Response.json({ success: true, data: { editable: true, items: [{
      itemId: 'line', requested: { product: 'original', name: 'Tonic Water', size: '330 ml', quantity: 3, unit: 'bottle', allowAlternatives: true },
      sourcing: null, marketplaceOffers: [],
    }] } });
    if (url.endsWith('/products?q=Ton')) return Response.json({ success: true, data: [product] });
    if (url.endsWith('/recommendation?productId=matched-product')) return Response.json({ success: true, data: {
      marketplaceOffers: [{
        tenantId: 'empty', tenantName: 'Out of Stock Vendor', subProductId: 'empty-listing',
        sizes: [{ sizeId: 'empty-size', displayName: '200 ml', packagingType: 'bottle', availableStock: 0, warehouses: [] }],
      }], vendorOptions: [{
        tenantName: 'Drinks Vendor', sizeName: '200 ml', packagingType: 'bottle',
        allocatedQuantity: 3, status: 'available', proposedUnitPrice: 250, procurementCost: 600, quotes: [quote],
      }, {
        tenantName: 'Second Drinks Vendor', sizeName: '200 ml', packagingType: 'bottle',
        allocatedQuantity: 3, status: 'available', proposedUnitPrice: 260, procurementCost: 630,
        quotes: [{ ...quote, tenantId: 'second', subProductId: 'second-listing', unitCost: 210 }],
      }],
    } });
    const body = JSON.parse(String(options.body)) as Record<string, unknown>;
    writes.push(body);
    return Response.json({ success: true, data: { ...body, __v: 0 } });
  }));
  function Harness() {
    return <SourcingWorkspace requestId="request" status="under_review"
      resource={useBusinessResource<SourcingWorkspaceData>('/admin/requests/request/sourcing')} />;
  }
  render(<Harness />);
  const search = await screen.findByRole('combobox', { name: 'Search catalogue for Tonic Water' });
  fireEvent.focus(search);
  fireEvent.change(search, { target: { value: 'Ton' } });
  const replacement = await screen.findByRole('option', { name: product.name });
  if (interaction === 'pointer') {
    expect(fireEvent.mouseDown(replacement)).toBe(false);
  } else {
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    await waitFor(() => expect(search.getAttribute('aria-activedescendant')).toBe(replacement.id));
    fireEvent.keyDown(search, { key: 'Enter' });
  }
  const vendor = await screen.findByRole('button', { name: 'Vendor and size for Tonic Water' });
  await waitFor(() => expect(vendor.textContent).toContain('Choose a vendor'));
  expect((screen.getByRole('button', { name: 'Save sourcing line' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.keyDown(vendor, { key: 'ArrowDown' });
  await screen.findByRole('option', { name: /Drinks Vendor.*200 ml.*bottle.*₦200.*platform cost/ });
  const unavailable = screen.getByRole('option', { name: /Out of Stock Vendor.*No eligible stock/ });
  expect(unavailable.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(unavailable);
  expect(vendor.textContent).toContain('Choose a vendor');
  fireEvent.click(screen.getByRole('option', { name: /Second Drinks Vendor.*200 ml/ }));
  expect(vendor.textContent).toContain('Second Drinks Vendor');
  expect(writes).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await screen.findByText('Sourcing line saved.');
  expect(writes).toMatchObject([{ quotes: [expect.objectContaining({ productId: product._id, tenantId: 'second', unitCost: 210 })] }]);
});
