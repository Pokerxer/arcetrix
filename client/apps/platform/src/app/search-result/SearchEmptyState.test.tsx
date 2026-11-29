import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SearchEmptyState from './SearchEmptyState';

afterEach(cleanup);

describe('SearchEmptyState', () => {
  it('renders the no-results message and popular search chips', () => {
    const onSearch = vi.fn();
    render(<SearchEmptyState hasQuery hasFilters={false} onSearch={onSearch} onClearFilters={() => {}} />);
    expect(screen.getByText('No drinks found')).toBeTruthy();
    expect(screen.getByText('Popular searches')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Whiskey' }));
    expect(onSearch).toHaveBeenCalledWith('Whiskey');
  });

  it('shows the browse message and popular chips when there is no query', () => {
    render(<SearchEmptyState hasQuery={false} hasFilters={false} onSearch={() => {}} onClearFilters={() => {}} />);
    expect(screen.getByText('What are you looking for?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gin' })).toBeTruthy();
  });

  it('offers clear filters only when filters are active', () => {
    const onClearFilters = vi.fn();
    const { rerender } = render(
      <SearchEmptyState hasQuery hasFilters onSearch={() => {}} onClearFilters={onClearFilters} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
    rerender(<SearchEmptyState hasQuery hasFilters={false} onSearch={() => {}} onClearFilters={onClearFilters} />);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });
});
