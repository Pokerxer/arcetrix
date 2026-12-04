// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ListingDetailsAccess from './listing-details-access';

vi.mock('@/hooks/use-authorization', () => ({
  useAuthorization: () => ({ user: { token: 'test-token' }, isLoading: false }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows only server-approved quantities and submits listing fields separately', async () => {
  const fetch = vi.fn(async (_url: string, options: RequestInit) => ({
    ok: true,
    json: async () => options.method === 'PATCH' ? { success: true } : {
      data: {
        listings: [
          { _id: 'visible', sku: 'SKU-1', product: { name: 'Lager' },
            quantities: [{ warehouseId: 'north', warehouse: 'North', onHand: 10, available: 8 }] },
          { _id: 'hidden', sku: 'SKU-2', product: { name: 'Stout' } },
        ],
        count: 2, page: 1, canEdit: true,
      },
    },
  }));
  vi.stubGlobal('fetch', fetch);
  render(<ListingDetailsAccess />);
  expect(await screen.findByText('North · 10 on hand · 8 available')).toBeDefined();
  expect(screen.getAllByRole('list', { name: 'Warehouse quantities' })).toHaveLength(1);
  fireEvent.click(screen.getAllByRole('button', { name: 'Edit details' })[0]);
  fireEvent.change(screen.getByLabelText('Short description'), { target: { value: 'Crisp lager' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Listing details saved.');
  const write = fetch.mock.calls.find(([, options]) => options.method === 'PATCH');
  expect(JSON.parse(write?.[1].body as string)).toEqual({ shortDescriptionOverride: 'Crisp lager' });
});
