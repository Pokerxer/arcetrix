import React, { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ModalSearchUIProvider, useModalSearchUIContext } from '@/context/ModalSearchContext';
import type { ModalSearchDataValue } from '@/context/ModalSearchContext';
import type { ProductType } from '@/types/product.types';
import ModalSearch from '@/components/Modal/ModalSearch';

// The data context is stubbed with a fixture (network-free); the UI context
// (open/close) stays real so dialog closing is asserted for real.
const fixture: { current: ModalSearchDataValue | null } = { current: null };
vi.mock('@/context/ModalSearchContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/context/ModalSearchContext')>();
  return { ...actual, useModalSearchContext: () => fixture.current! };
});

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/context/ShoppingLocationContext', () => ({
  useShoppingLocation: () => ({ location: null }),
}));

const JAMESON: ProductType = {
  id: 'p1',
  slug: 'jameson-irish-whiskey-700ml',
  name: 'Jameson Irish Whiskey',
  type: 'spirit',
  price: 18500,
  volumeMl: 700,
  category: { name: 'Whiskey', type: 'alcohol' },
  brand: { name: 'Jameson' },
  // Clutter that must NOT appear in the row:
  producer: 'Irish Distillers',
  caskType: 'sherry_cask',
  images: [{ url: '/jameson.jpg' }],
  availability: { totalStock: 24, inStock: true },
};

function searchState(overrides: Partial<ModalSearchDataValue> = {}): ModalSearchDataValue {
  return {
    searchQuery: 'jameson',
    setSearchQuery: vi.fn(),
    searchResults: { products: [JAMESON], total: 1, page: 1, totalPages: 1 },
    isSearching: false,
    searchError: null,
    hasMore: false,
    filters: {},
    setFilters: vi.fn(),
    updateFilter: vi.fn(),
    clearFilters: vi.fn(),
    performSearch: vi.fn(async () => {}),
    loadMoreResults: vi.fn(async () => {}),
    clearSearch: vi.fn(),
    recentSearches: [],
    addRecentSearch: vi.fn(),
    clearRecentSearches: vi.fn(),
    removeRecentSearch: vi.fn(),
    popularSearches: [],
    suggestions: [],
    isLoadingSuggestions: false,
    fetchSuggestions: vi.fn(),
    ...overrides,
  };
}

/** Opens the real dialog on mount (as the header search button would). */
function OpenOnMount() {
  const { openModalSearch } = useModalSearchUIContext();
  useEffect(() => { openModalSearch(); }, [openModalSearch]);
  return null;
}

function renderModalOpen() {
  return render(
    <ModalSearchUIProvider>
      <OpenOnMount />
      <ModalSearch />
    </ModalSearchUIProvider>,
  );
}

function renderModalClosed() {
  return render(
    <ModalSearchUIProvider>
      <ModalSearch />
    </ModalSearchUIProvider>,
  );
}

beforeEach(() => {
  push.mockClear();
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

it('opens the exact product and closes the dialog on a single tap', () => {
  const state = searchState();
  fixture.current = state;
  renderModalOpen();
  expect(screen.getByRole('dialog')).toBeTruthy();

  fireEvent.click(screen.getByRole('option', { name: /Jameson Irish Whiskey/ }));

  expect(push).toHaveBeenCalledTimes(1);
  expect(push).toHaveBeenCalledWith('/product/jameson-irish-whiskey-700ml');
  expect(screen.queryByRole('dialog')).toBeNull();
  // The query rides along on the current history entry so Back can restore it.
  expect(window.location.search).toContain('q=jameson');
});

it('opens the exact product via keyboard (ArrowDown + Enter)', () => {
  const state = searchState();
  fixture.current = state;
  renderModalOpen();

  const input = screen.getByRole('combobox');
  input.focus();
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.keyDown(input, { key: 'Enter' });

  expect(push).toHaveBeenCalledWith('/product/jameson-irish-whiskey-700ml');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('rows show essentials (size, price, availability) and omit producer, cask and audio controls', () => {
  const lowStock: ProductType = {
    ...JAMESON,
    id: 'p2',
    slug: 'jameson-18-year-750ml',
    name: 'Jameson 18 Year Old',
    volumeMl: 750,
    availability: { totalStock: 3, inStock: true },
  };
  const soldOut: ProductType = {
    ...JAMESON,
    id: 'p3',
    slug: 'jameson-black-barrel-1l',
    name: 'Jameson Black Barrel',
    availability: { totalStock: 0, inStock: false },
  };
  fixture.current = searchState({
    searchResults: { products: [JAMESON, lowStock, soldOut], total: 3, page: 1, totalPages: 1 },
  });
  renderModalOpen();

  // Essentials present:
  expect(screen.getAllByText('700 ml')[0]).toBeTruthy();
  expect(screen.getByText('750 ml')).toBeTruthy();
  expect(screen.getAllByText(/18,500/).length).toBeGreaterThan(0);
  expect(screen.getByText('In stock')).toBeTruthy();
  expect(screen.getByText('3 left')).toBeTruthy();
  expect(screen.getAllByText('Out of stock').length).toBeGreaterThan(0);

  // Producer/cask detail and AI audio controls stay on the product page:
  expect(screen.queryByText(/Irish Distillers/)).toBeNull();
  expect(screen.queryByText(/Cask/i)).toBeNull();
  expect(screen.queryByTitle(/Fish Audio/)).toBeNull();
  expect(screen.queryByLabelText(/Listen to/)).toBeNull();
});

it('restores the dialog when mounted on a marked history entry', () => {
  window.history.replaceState({}, '', '/?q=jameson');
  const setSearchQuery = vi.fn();
  fixture.current = searchState({ searchQuery: '', searchResults: null, setSearchQuery });
  renderModalClosed();

  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(setSearchQuery).toHaveBeenCalledWith('jameson');
});

it('drops the Back marker when the dialog is dismissed, so Back never resurrects it', () => {
  fixture.current = searchState();
  renderModalOpen();

  // goProduct-style marker on the current entry while the dialog is open.
  act(() => {
    window.history.replaceState({}, '', '/?q=jameson');
  });
  expect(window.location.search).toContain('q=jameson');

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(window.location.search).not.toContain('q=jameson');

  // A later Back (popstate) has nothing to restore.
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(fixture.current?.setSearchQuery).not.toHaveBeenCalled();
});

it('still navigates via the product id when the slug is missing', () => {
  const noSlug: ProductType = { ...JAMESON, id: 'p4', slug: '', _id: undefined };
  fixture.current = searchState({
    searchResults: { products: [noSlug], total: 1, page: 1, totalPages: 1 },
  });
  renderModalOpen();

  fireEvent.click(screen.getByRole('option', { name: /Jameson/ }));
  expect(push).toHaveBeenCalledWith('/product/p4');
  expect(screen.queryByRole('dialog')).toBeNull();
});

async function traverseHistory(direction: 'back' | 'forward') {
  await act(async () => {
    await new Promise<void>((resolve) => {
      window.addEventListener('popstate', () => resolve(), { once: true });
      window.history[direction]();
    });
  });
}

it('restores the query on Back and closes the restored dialog on Forward', async () => {
  const state = searchState();
  fixture.current = state;
  push.mockImplementationOnce((href) => window.history.pushState({}, '', href));
  renderModalOpen();

  fireEvent.click(screen.getByRole('option', { name: /Jameson/ }));
  expect(screen.queryByRole('dialog')).toBeNull();

  await traverseHistory('back');
  expect(window.location.search).toBe('?q=jameson');
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(state.setSearchQuery).toHaveBeenCalledWith('jameson');

  await traverseHistory('forward');
  expect(window.location.pathname).toBe('/product/jameson-irish-whiskey-700ml');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.body.style.overflow).toBe('');
});

it('restores the marked query on Back even when the dialog is already open', async () => {
  window.history.replaceState({}, '', '/?q=jameson');
  window.history.pushState({}, '', '/product/jameson-irish-whiskey-700ml');
  const state = searchState({ searchQuery: 'maltina', searchResults: null });
  fixture.current = state;
  renderModalOpen();

  await traverseHistory('back');
  expect(state.setSearchQuery).toHaveBeenCalledWith('jameson');
  expect(screen.getByRole('dialog')).toBeTruthy();

  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
  expect(document.body.style.overflow).toBe('');
});
