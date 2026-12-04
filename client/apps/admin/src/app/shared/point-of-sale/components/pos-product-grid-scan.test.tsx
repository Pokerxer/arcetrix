// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';
import POSProductGrid from './pos-product-grid';
import type { POSProduct } from '../types';

const { products, noop } = vi.hoisted(() => ({
  noop: () => {},
  products: [
    { _id: 'sku-match', sku: '001234', sizes: [], availableStock: 10 },
    {
      _id: 'bottle',
      product: { name: 'Bottle' },
      sizes: [
        { _id: 'small', barcode: '1234', displayName: '35cl', availableStock: 9 },
        { _id: 'large', barcode: '001234', displayName: '75cl', availableStock: 2 },
      ],
    },
  ],
}));

vi.mock('./pos-product-card', () => ({ default: () => null }));
vi.mock('./pos-combo-picker', () => ({ default: () => null }));
vi.mock('../offline/api', () => ({ getProducts: async () => products }));
vi.mock('../offline/use-online-status', () => ({ useOnlineStatus: () => true }));
vi.mock('../api', () => ({ posApi: { getCombos: async () => ({ combos: [] }) } }));
vi.mock('../store', () => ({
  usePOSActiveShop: () => ({}),
  usePOSAuth: () => ({ token: 'test' }),
  usePOSCart: () => ({ items: [], addItem: noop }),
  usePOSCombos: () => ({ combos: [], setCombos: noop }),
  usePOSPricelist: () => ({}),
  usePOSProducts: () => ({ setProducts: noop }),
  usePOSSaleSignal: () => ({ saleCounter: 0 }),
  usePOSSettings: () => ({ allowOverselling: false }),
  usePOSUI: () => {
    const [searchQuery, setSearchQuery] = useState('');
    return { activeView: 'sell', searchQuery, setSearchQuery, selectedCategory: '', setSelectedCategory: noop };
  },
  usePOSWarehouse: () => ({}),
}));

test('scans the selected bottle size into the cart even while the product search has focus', async () => {
  const onAddToCart = vi.fn<(product: POSProduct, sizeId?: string, quantity?: number) => void>();
  const view = render(<POSProductGrid onAddToCart={onAddToCart} />);
  await screen.findByText('2', { exact: true });

  const search = screen.getByRole('textbox');
  search.focus();
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], now: 1000 });
  try {
    for (let scan = 0; scan < 2; scan++) {
      let value = '';
      for (const key of '001234') {
        fireEvent.keyDown(search, { key });
        value += key;
        fireEvent.change(search, { target: { value } });
      }
      expect(screen.getByRole('textbox')).toBe(search);
      expect((search as HTMLInputElement).value).toBe('001234');
      fireEvent.keyDown(search, { key: 'Enter' });
      expect(onAddToCart).toHaveBeenCalledTimes(scan + 1);
      expect(screen.getByRole('textbox')).toBe(search);
      expect(document.activeElement).toBe(search);
    }
    expect(onAddToCart.mock.calls).toEqual([
      [products[1], 'large', 1],
      [products[1], 'large', 1],
    ]);
    expect(screen.getByText('Added: Bottle – 75cl')).toBeTruthy();
    expect((search as HTMLInputElement).value).toBe('');
  } finally {
    view.unmount();
    vi.useRealTimers();
  }
});
