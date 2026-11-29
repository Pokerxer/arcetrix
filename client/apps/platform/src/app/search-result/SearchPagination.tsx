'use client';
import { PiCaretLeft, PiCaretRight } from 'react-icons/pi';
import { pageWindow } from './searchResultParams';

interface SearchPaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}

export default function SearchPagination({ page, pageCount, onPageChange }: SearchPaginationProps) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Search results pages" className="flex flex-wrap items-center justify-center gap-2 md:mt-10 mt-7">
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous results page"
        disabled={page === 1}
        className="px-3 py-2 border border-line rounded-lg hover:bg-gray-50 disabled:opacity-50"
      >
        <PiCaretLeft size={16} />
      </button>
      {pageWindow(page, pageCount).map((item, index) =>
        item === '…' ? (
          <span key={`ellipsis-${index}`} className="px-2 text-sm text-gray-400">…</span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPageChange(item)}
            aria-current={item === page ? 'page' : undefined}
            className={`px-3.5 py-2 border rounded-lg text-sm ${
              item === page ? 'border-[#b20202] bg-[#b20202] text-white' : 'border-line hover:bg-gray-50'
            }`}
          >
            {item}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        aria-label="Next results page"
        disabled={page === pageCount}
        className="px-3 py-2 border border-line rounded-lg hover:bg-gray-50 disabled:opacity-50"
      >
        <PiCaretRight size={16} />
      </button>
    </nav>
  );
}
