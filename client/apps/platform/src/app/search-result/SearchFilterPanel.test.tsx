import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SearchFilterPanel from './SearchFilterPanel';

afterEach(cleanup);

const facets = {
  brands: [{ name: 'Jacob’s', slug: 'jacobs' }],
  origins: ['France', 'Italy'],
  categories: [{ name: 'Wine', slug: 'wine' }, { name: 'Beer', slug: 'beer' }],
  priceRange: { min: 1000, max: 500000 },
};

describe('SearchFilterPanel', () => {
  it('renders nothing when closed', () => {
    const { container } = render(
      <SearchFilterPanel open={false} facets={facets} filters={{}} onApply={() => {}} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('toggles facet chips through onApply with slugs', () => {
    const onApply = vi.fn();
    render(<SearchFilterPanel open facets={facets} filters={{}} onApply={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: 'Wine' }));
    expect(onApply).toHaveBeenCalledWith({ category: 'wine' });
  });

  it('clears an already-selected facet chip', () => {
    const onApply = vi.fn();
    render(<SearchFilterPanel open facets={facets} filters={{ category: 'wine' }} onApply={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: 'Wine' }));
    expect(onApply).toHaveBeenCalledWith({ category: undefined });
  });

  it('applies the price range', () => {
    const onApply = vi.fn();
    render(<SearchFilterPanel open facets={facets} filters={{}} onApply={onApply} />);
    fireEvent.change(screen.getByLabelText('Min price (₦)'), { target: { value: '5000' } });
    fireEvent.change(screen.getByLabelText('Max price (₦)'), { target: { value: '20000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply price' }));
    expect(onApply).toHaveBeenCalledWith({ minPrice: 5000, maxPrice: 20000 });
  });
});
