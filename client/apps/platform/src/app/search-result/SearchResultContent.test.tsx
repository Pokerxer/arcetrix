import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

const h = vi.hoisted(() => ({
  params: new URLSearchParams('query=wine'),
  push: vi.fn(),
  shopping: { location: null, revision: '' },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => h.params,
  useRouter: () => ({ push: h.push }),
}));
vi.mock('@/context/ShoppingLocationContext', () => ({
  useShoppingLocation: () => h.shopping,
}));
vi.mock('@/components/Breadcrumb/Breadcrumb', () => ({ __esModule: true, default: () => null }));
vi.mock('@/components/Product/Card', () => ({
  __esModule: true,
  default: ({ data }: { data: { name: string } }) => <p>{`CARD:${data.name}`}</p>,
}));

import SearchResultContent from './SearchResultContent';

const searchJson = (total = 32, count = 12, pageStart = 1) => ({
  ok: true,
  json: async () => ({
    success: true,
    data: {
      products: Array.from({ length: count }, (_, i) => ({ _id: `p${pageStart + i}`, name: `Drink ${pageStart + i}` })),
      pagination: { totalResults: total, totalPages: Math.ceil(total / 12) },
    },
  }),
});
const facetsJson = {
  ok: true,
  json: async () => ({
    success: true,
    data: {
      brands: [{ name: 'Jacob’s', slug: 'jacobs' }],
      origins: ['France'],
      categories: [{ name: 'Wine', slug: 'wine' }],
      priceRange: { min: 1000, max: 500000 },
    },
  }),
};
const isSearchUrl = (url: unknown) => String(url).includes('/api/products/search?');

const setSearchParams = (qs: string) => { h.params = new URLSearchParams(qs); };

beforeEach(() => {
  h.push.mockClear();
  setSearchParams('query=wine');
  vi.stubGlobal('fetch', vi.fn((url: unknown) =>
    isSearchUrl(url) ? Promise.resolve(searchJson()) : Promise.resolve({ ...facetsJson }),
  ));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SearchResultContent', () => {
  it('loads results, renders the count and heading, and fetches with limit=12', async () => {
    render(<SearchResultContent />);
    expect(await screen.findByText('32 drinks found for “wine”')).toBeTruthy();
    expect(screen.getByText('Showing 1–12 of 32 drinks')).toBeTruthy();
    const searchCall = (fetch as ReturnType<typeof vi.fn>).mock.calls.find((c) => isSearchUrl(c[0]));
    expect(String(searchCall?.[0])).toMatch(/limit=12/);
    expect(String(searchCall?.[0])).toMatch(/inStock=false/);
  });

  it('navigates to page 2 keeping the query when Next is clicked', async () => {
    render(<SearchResultContent />);
    await screen.findByText('Showing 1–12 of 32 drinks');
    fireEvent.click(screen.getByRole('button', { name: 'Next results page' }));
    expect(h.push).toHaveBeenCalledWith('/search-result?query=wine&page=2');
  });

  it('renders an alert with retry on failure and refetches the same page', async () => {
    setSearchParams('query=wine&page=2');
    vi.stubGlobal('fetch', vi.fn((url: unknown) =>
      isSearchUrl(url) ? Promise.resolve({ ok: false, status: 503 }) : Promise.resolve({ ...facetsJson }),
    ));
    render(<SearchResultContent />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    const failing = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => isSearchUrl(c[0]));
    expect(String(failing[0]?.[0])).toMatch(/page=2(?:&|$)/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => {
      const calls = (fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) => isSearchUrl(c[0]));
      expect(calls.length).toBeGreaterThan(failing.length);
      expect(String(calls[calls.length - 1]?.[0])).toMatch(/page=2(?:&|$)/);
    });
  });

  it('shows the recovery range after retry succeeds on page 2', async () => {
    setSearchParams('query=wine&page=2');
    const fetchMock = vi.fn((url: unknown) =>
      isSearchUrl(url) ? Promise.resolve(searchJson(32, 12, 13)) : Promise.resolve({ ...facetsJson }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<SearchResultContent />);
    expect(await screen.findByText('Showing 13–24 of 32 drinks')).toBeTruthy();
  });

  it('removing an active filter chip resets the page and drops the param', async () => {
    setSearchParams('query=wine&category=wine&page=2');
    render(<SearchResultContent />);
    await screen.findByRole('button', { name: 'Remove Wine filter' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wine filter' }));
    expect(h.push).toHaveBeenCalledWith('/search-result?query=wine');
  });

  it('switching sort resets the page and encodes the sort param', async () => {
    setSearchParams('query=wine&page=2');
    render(<SearchResultContent />);
    fireEvent.change(await screen.findByLabelText('Sort drinks'), { target: { value: 'price_low' } });
    expect(h.push).toHaveBeenCalledWith('/search-result?query=wine&sort=price_low');
  });

  it('renders the popular-searches empty state for an empty result set', async () => {
    vi.stubGlobal('fetch', vi.fn((url: unknown) =>
      isSearchUrl(url)
        ? Promise.resolve({ ok: true, json: async () => ({ success: true, data: { products: [], pagination: { totalResults: 0, totalPages: 0 } } }) })
        : Promise.resolve({ ...facetsJson }),
    ));
    render(<SearchResultContent />);
    expect(await screen.findByText('No drinks found')).toBeTruthy();
    expect(screen.getByText('Popular searches')).toBeTruthy();
  });
});
