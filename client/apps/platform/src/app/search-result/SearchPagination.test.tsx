import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SearchPagination from './SearchPagination';

afterEach(cleanup);

describe('SearchPagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = render(<SearchPagination page={1} pageCount={1} onPageChange={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('marks the current page and moves on click', () => {
    const onPageChange = vi.fn();
    render(<SearchPagination page={2} pageCount={4} onPageChange={onPageChange} />);
    expect(screen.getByRole('button', { name: '2', current: 'page' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it('disables prev on first page and next on last page', () => {
    const { rerender } = render(<SearchPagination page={1} pageCount={4} onPageChange={() => {}} />);
    expect((screen.getByRole('button', { name: 'Previous results page' }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<SearchPagination page={4} pageCount={4} onPageChange={() => {}} />);
    expect((screen.getByRole('button', { name: 'Next results page' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders ellipsis for large gaps', () => {
    render(<SearchPagination page={6} pageCount={10} onPageChange={() => {}} />);
    expect(screen.getAllByText('…').length).toBe(2);
  });
});
