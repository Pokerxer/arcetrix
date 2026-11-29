import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SearchFilterBar from './SearchFilterBar';

afterEach(cleanup);

const base = {
  sort: undefined,
  inStock: false,
  panelOpen: false,
  onTogglePanel: () => {},
  onSortChange: () => {},
  onInStockChange: () => {},
  onRemoveFilter: () => {},
  onClearAll: () => {},
};

describe('SearchFilterBar', () => {
  it('changes sort and in-stock via their controls', () => {
    const onSortChange = vi.fn();
    const onInStockChange = vi.fn();
    render(<SearchFilterBar {...base} activeFilters={[]} onSortChange={onSortChange} onInStockChange={onInStockChange} />);
    fireEvent.change(screen.getByLabelText('Sort drinks'), { target: { value: 'price_low' } });
    expect(onSortChange).toHaveBeenCalledWith('price_low');
    fireEvent.click(screen.getByLabelText('In stock only'));
    expect(onInStockChange).toHaveBeenCalledWith(true);
  });

  it('shows an active filter badge and removes a chip', () => {
    const onRemoveFilter = vi.fn();
    render(
      <SearchFilterBar
        {...base}
        activeFilters={[{ key: 'category', label: 'Wine' }]}
        onRemoveFilter={onRemoveFilter}
      />,
    );
    expect(screen.getByText('1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wine filter' }));
    expect(onRemoveFilter).toHaveBeenCalledWith('category');
  });

  it('toggles the panel and shows Clear all only when filters exist', () => {
    const onTogglePanel = vi.fn();
    const onClearAll = vi.fn();
    const { rerender } = render(
      <SearchFilterBar {...base} activeFilters={[]} panelOpen={false} onTogglePanel={onTogglePanel} onClearAll={onClearAll} />,
    );
    expect(screen.queryByRole('button', { name: 'Clear all' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }));
    expect(onTogglePanel).toHaveBeenCalledTimes(1);
    rerender(
      <SearchFilterBar {...base} activeFilters={[{ key: 'origin', label: 'France' }]} panelOpen onTogglePanel={onTogglePanel} onClearAll={onClearAll} />,
    );
    expect(screen.getByRole('button', { name: /Filters/ }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});
