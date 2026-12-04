import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import CataloguePicker from './CataloguePicker';
import type { EditorItem } from './ProcurementItems';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('shows purchase-style cards and edits each selected size from the catalogue', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    success: true, data: { products: [{
      _id: 'tonic', name: 'Tonic', slug: 'tonic', sizeVariants: ['Can 200ml', '500 ml'],
      primaryImage: { url: 'https://example.invalid/tonic.png' }, availability: { status: 'out_of_stock' },
    }], pagination: { totalPages: 2 } },
  }) });
  vi.stubGlobal('fetch', fetch);
  const add = vi.fn();
  const change = vi.fn();

  function TestCatalogue() {
    const [lines, setLines] = useState<EditorItem[]>([]);
    return <CataloguePicker lines={lines} setLines={next => { change(next); setLines(next); }} disabled={false}
      onAdd={item => { add(item); setLines(current => [...current, { ...item, editorKey: item.size || 'line' }]); }} />;
  }

  const { container } = render(<TestCatalogue />);
  const dialog = container.querySelector('dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  fireEvent.click(screen.getByRole('button', { name: 'Catalogue' }));

  const card = within(await screen.findByRole('article', { name: 'Tonic' }));
  const initial = new URL(fetch.mock.calls[0][0], 'http://localhost');
  expect(initial.pathname).toBe('/api/products/search');
  expect(initial.searchParams.get('inStock')).toBe('false');
  expect(initial.searchParams.has('q')).toBe(false);
  expect(card.getByRole('img', { name: 'Tonic' }).className).toContain('object-contain');
  expect(card.getByText('Available to source')).toBeTruthy();
  expect(card.getByRole('link', { name: /Open Tonic details/ }).getAttribute('href')).toBe('/product/tonic');
  expect(card.queryByRole('button', { name: 'Add Tonic 500 ml' })).toBeNull();

  fireEvent.click(card.getByRole('button', { name: /Choose size/ }));
  fireEvent.click(card.getByRole('button', { name: 'Add Tonic 500 ml' }));
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ product: 'tonic', size: '500 ml', quantity: 1 }));
  fireEvent.change(card.getByRole('spinbutton', { name: 'Quantity for Tonic 500 ml' }), { target: { value: '4' } });
  expect(change).toHaveBeenLastCalledWith([expect.objectContaining({ size: '500 ml', quantity: 4 })]);
  expect(card.getByText('4 in request')).toBeTruthy();
  fireEvent.click(card.getByRole('button', { name: 'Remove Tonic 500 ml from request' }));
  expect(change).toHaveBeenLastCalledWith([]);
  expect(card.queryByText('4 in request')).toBeNull();
  fireEvent.click(card.getByRole('button', { name: 'Add Tonic Can 200ml' }));
  expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ size: 'Can 200ml', unit: 'can' }));

  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(new URL(fetch.mock.calls[1][0], 'http://localhost').searchParams.get('page')).toBe('2');
});

it('commits search terms using Enter and commas and can remove a term', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    success: true, data: { products: [], pagination: { totalPages: 0 } },
  }) });
  vi.stubGlobal('fetch', fetch);
  const { container } = render(<CataloguePicker lines={[]} setLines={vi.fn()} onAdd={vi.fn()} disabled={false} />);
  const dialog = container.querySelector('dialog')!;
  dialog.showModal = () => dialog.setAttribute('open', '');
  fireEvent.click(screen.getByRole('button', { name: 'Catalogue' }));
  await screen.findByText(/No products found/);
  const search = screen.getByRole('textbox', { name: 'Search catalogue' });
  fireEvent.change(search, { target: { value: 'Indian Tonic' } });
  fireEvent.keyDown(search, { key: 'Enter' });
  fireEvent.change(search, { target: { value: '501001, ' } });
  expect(screen.getByRole('button', { name: 'Remove search Indian Tonic' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Remove search 501001' })).toBeTruthy();
  const lastParams = () => new URL(fetch.mock.calls.at(-1)![0], 'http://localhost').searchParams;
  await waitFor(() => expect(lastParams().get('q')).toBe('Indian Tonic, 501001'));
  expect(lastParams().get('matchCatalogueTerms')).toBe('true');

  fireEvent.click(screen.getByRole('button', { name: 'Remove search Indian Tonic' }));
  await waitFor(() => expect(lastParams().get('q')).toBe('501001'));
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  await waitFor(() => expect(lastParams().has('q')).toBe(false));
});
