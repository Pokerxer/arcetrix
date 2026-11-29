import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SearchHero from './SearchHero';

afterEach(cleanup);

vi.mock('@/components/Breadcrumb/Breadcrumb', () => ({ __esModule: true, default: () => null }));

describe('SearchHero', () => {
  it('renders the heading and the current query in the input', () => {
    render(<SearchHero heading="12 drinks found for “wine”" query="wine" onSearch={() => {}} />);
    expect(screen.getByRole('heading', { name: '12 drinks found for “wine”' })).toBeTruthy();
    expect((screen.getByLabelText('Search drinks') as HTMLInputElement).value).toBe('wine');
  });

  it('submits a trimmed query on Enter and on button click', () => {
    const onSearch = vi.fn();
    render(<SearchHero heading="Find your next drink" query="" onSearch={onSearch} />);
    const input = screen.getByLabelText('Search drinks');
    fireEvent.change(input, { target: { value: '  gin  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSearch).toHaveBeenCalledWith('gin');
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(onSearch).toHaveBeenCalledTimes(2);
  });

  it('ignores empty submissions', () => {
    const onSearch = vi.fn();
    render(<SearchHero heading="Find your next drink" query="" onSearch={onSearch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('follows query prop changes in the input', () => {
    const { rerender } = render(<SearchHero heading="h" query="wine" onSearch={() => {}} />);
    rerender(<SearchHero heading="h" query="gin" onSearch={() => {}} />);
    expect((screen.getByLabelText('Search drinks') as HTMLInputElement).value).toBe('gin');
  });
});
