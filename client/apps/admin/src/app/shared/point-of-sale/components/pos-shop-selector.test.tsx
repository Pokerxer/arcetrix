// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { posApi } from '../api';
import ShopSelector from './pos-shop-selector';

// localStorage is undefined under this Node + jsdom setup; the store persists through it.
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const wuse = { _id: 'wuse', name: 'Wuse Bar', mode: 'retail' as const, color: '#000', description: '', active: true, createdAt: '' };

it('hides the built-in Retail register from a cashier not assigned to it', async () => {
  vi.spyOn(posApi, 'listShops').mockResolvedValue({ shops: [wuse], retailAllowed: false });
  render(<ShopSelector token="t" />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Select shop: Wuse Bar' })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Select shop: Wuse Bar' }));
  expect(screen.queryByText('RETAIL')).toBeNull();
});

it('keeps Retail for users the server permits', async () => {
  vi.spyOn(posApi, 'listShops').mockResolvedValue({ shops: [wuse], retailAllowed: true });
  render(<ShopSelector token="t" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Select shop: RETAIL' }));
  expect(await screen.findByText('Wuse Bar')).toBeTruthy();
});
