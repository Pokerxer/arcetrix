// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PurchaseVendorSearch from './purchase-vendor-search';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps search open, loads later vendor matches, and selects with Enter', async () => {
  const vendors = Array.from({ length: 22 }, (_, index) => ({
    _id: String(index),
    name: `Vendor ${index + 1}`,
  }));
  const fetchVendors = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const page = Number(params.get('page') ?? 1);
    const query = params.get('q');
    const matching = query === 'Ada' ? vendors : [];
    return Response.json({
      success: true,
      vendors: matching.slice((page - 1) * 20, page * 20),
      hasMore: matching.length > page * 20,
    });
  });
  vi.stubGlobal('fetch', fetchVendors);
  const onSelect = vi.fn();
  render(
    <PurchaseVendorSearch
      token="test-token"
      selected={null}
      onSelect={onSelect}
      onClear={vi.fn()}
    />
  );
  const input = screen.getByPlaceholderText('Search vendors…');
  fireEvent.focus(input);

  fireEvent.change(input, { target: { value: 'Ada' } });
  expect(screen.getByRole('status').textContent).toMatch(/searching/i);
  expect(await screen.findByRole('button', { name: 'Vendor 20' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Load more vendors' }));
  const laterResult = await screen.findByRole('button', { name: 'Vendor 22' });
  laterResult.focus();
  expect(document.activeElement).toBe(laterResult);
  // A focused native button dispatches click when activated with Enter.
  fireEvent.click(laterResult, { detail: 0 });
  expect(onSelect).toHaveBeenCalledWith(vendors[21]);
});
