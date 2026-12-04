export default function PurchaseOrdersPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  const buttonClass =
    'rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 enabled:hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-700 disabled:opacity-50';

  return (
    <nav
      aria-label="Purchase order pages"
      className="mt-4 flex flex-wrap items-center justify-end gap-2"
    >
      <button
        type="button"
        className={buttonClass}
        disabled={page === 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </button>
      <span aria-live="polite" className="px-1 text-sm text-gray-600">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className={buttonClass}
        disabled={page === totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
