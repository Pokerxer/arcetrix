// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PurchasesCatalogModal from './purchases-catalog-modal';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('opens a filter sidebar and requests subcategory results from the first page', async () => {
  const fetchCatalogue = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const page = Number(params.get('page'));
    return Response.json({
      success: true,
      data: {
        subProducts: [],
        pagination: {
          page,
          pages: 2,
          total: 48,
          hasNext: page === 1,
          hasPrev: page > 1,
        },
        ...(params.get('facets') === 'true' && {
          facets: {
            categories: [{ id: 'spirits', name: 'Spirits' }],
            subcategories: [
              { id: 'whisky', name: 'Whisky', categoryId: 'spirits' },
            ],
            brands: [],
            types: [],
          },
        }),
      },
    });
  });
  vi.stubGlobal('fetch', fetchCatalogue);
  const onClose = vi.fn();
  render(
    <PurchasesCatalogModal
      open
      token="token"
      qtyMap={{}}
      onClose={onClose}
      onAdd={vi.fn()}
      onSetQty={vi.fn()}
      onRemove={vi.fn()}
    />
  );
  fireEvent.click(
    await screen.findByRole('button', { name: 'Next catalogue page' })
  );
  await waitFor(() =>
    expect(fetchCatalogue.mock.calls.at(-1)?.[0]).toContain('page=2')
  );

  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  const sidebar = screen.getByRole('dialog', { name: 'Catalogue filters' });
  fireEvent.click(within(sidebar).getByRole('checkbox', { name: 'Whisky' }));
  await waitFor(() => {
    const params = new URL(fetchCatalogue.mock.calls.at(-1)![0]).searchParams;
    expect(params.get('subcategories')).toBe('whisky');
    expect(params.get('page')).toBe('1');
  });
  fireEvent.click(within(sidebar).getByRole('button', { name: 'Done' }));
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Catalogue filters' })
    ).toBeNull()
  );
  expect(
    screen.getByRole('dialog', { name: 'Product catalogue' })
  ).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Filters, 1 active' }));
  const reopened = screen.getByRole('dialog', { name: 'Catalogue filters' });
  fireEvent.click(
    within(reopened).getByRole('button', { name: 'Clear filters' })
  );
  await waitFor(() => {
    const params = new URL(fetchCatalogue.mock.calls.at(-1)![0]).searchParams;
    expect(params.has('subcategories')).toBe(false);
  });
  fireEvent.keyDown(
    within(reopened).getByRole('button', { name: 'Close catalogue filters' }),
    { key: 'Escape' }
  );
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Catalogue filters' })
    ).toBeNull()
  );
  expect(onClose).not.toHaveBeenCalled();
});
