'use client';

// app/shared/warehouses/warehouse-detail/stock-pager.tsx
// Page navigation + per-page selector for the stock grid/table.
// Page maths lives in stock-filters.ts (paginate / pageWindow).

import { PiCaretLeftBold, PiCaretRightBold } from 'react-icons/pi';
import { PAGE_SIZES, pageWindow } from './stock-filters';

export default function StockPager({
  page,
  pageCount,
  from,
  to,
  total,
  perPage,
  onPageChange,
  onPerPageChange,
}: {
  page: number;
  pageCount: number;
  from: number;
  to: number;
  total: number;
  perPage: number;
  onPageChange: (p: number) => void;
  onPerPageChange: (n: number) => void;
}) {
  const btn =
    'inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <nav
      aria-label="Stock pages"
      className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#ece4d6] bg-white px-4 py-3 text-sm shadow-sm"
    >
      <span className="text-gray-500">
        Showing{' '}
        <b className="tabular-nums text-gray-800">
          {from.toLocaleString()}–{to.toLocaleString()}
        </b>{' '}
        of{' '}
        <b className="tabular-nums text-gray-800">{total.toLocaleString()}</b>
      </span>

      <label className="inline-flex items-center gap-2 text-gray-500">
        Per page
        <select
          value={perPage}
          onChange={(e) => onPerPageChange(Number(e.target.value))}
          className="rounded-lg border border-gray-200 bg-white py-1.5 pl-2.5 pr-7 text-sm font-medium text-gray-700 outline-none focus:border-[#b20202] focus:ring-2 focus:ring-[#b20202]/20"
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      {pageCount > 1 && (
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className={`${btn} text-gray-600 hover:bg-gray-100`}
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Previous page"
          >
            <PiCaretLeftBold className="h-4 w-4" />
          </button>
          {pageWindow(page, pageCount).map((p, i) =>
            p === '…' ? (
              <span key={`gap-${i}`} className="px-1 text-gray-400">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={`${btn} tabular-nums ${
                  p === page
                    ? 'bg-[#b20202] text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {p}
              </button>
            )
          )}
          <button
            type="button"
            className={`${btn} text-gray-600 hover:bg-gray-100`}
            onClick={() => onPageChange(page + 1)}
            disabled={page >= pageCount}
            aria-label="Next page"
          >
            <PiCaretRightBold className="h-4 w-4" />
          </button>
        </div>
      )}
    </nav>
  );
}
