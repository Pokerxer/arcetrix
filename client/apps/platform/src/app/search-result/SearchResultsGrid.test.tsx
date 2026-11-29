import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import SearchResultsGrid from './SearchResultsGrid';

vi.mock('@/components/Product/Card', () => ({
  __esModule: true,
  default: ({ data }: { data: { name: string } }) => <p>{`CARD:${data.name}`}</p>,
}));

afterEach(cleanup);

const products = Array.from({ length: 12 }, (_, i) => ({ _id: `p${i}`, name: `Drink ${i}` })) as never[];

describe('SearchResultsGrid', () => {
  it('shows skeletons while loading', () => {
    render(<SearchResultsGrid products={[]} loading offset={0} total={32} />);
    expect(screen.getByRole('status', { name: 'Searching drinks' })).toBeTruthy();
    expect(screen.queryByText(/Showing/)).toBeNull();
  });

  it('renders the count line and product cards when loaded', () => {
    render(<SearchResultsGrid products={products} loading={false} offset={0} total={32} />);
    expect(screen.getByText('Showing 1–12 of 32 drinks')).toBeTruthy();
    expect(screen.getAllByText(/CARD:/).length).toBe(12);
  });

  it('caps the upper range at the total', () => {
    render(<SearchResultsGrid products={products} loading={false} offset={24} total={32} />);
    expect(screen.getByText('Showing 25–32 of 32 drinks')).toBeTruthy();
  });
});
