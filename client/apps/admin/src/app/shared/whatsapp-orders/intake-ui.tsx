import type { ReactNode } from 'react';
import { PiCaretLeft, PiCaretRight, PiWarningCircle } from 'react-icons/pi';
import { parseDate } from '@/app/shared/ecommerce/order/order-view/format';
import styles from './intake.module.css';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency-ngn';

const currency = new Intl.NumberFormat(getCurrencyLocale(), {
  style: 'currency',
  currency: getCurrencyCode(),
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const date = new Intl.DateTimeFormat('en-NG', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Africa/Lagos',
});

export function intakeAmount(amount: number) {
  return currency.format(amount);
}

export function IntakeDate({ value }: { value: string }) {
  const parsed = parseDate(value);
  return parsed ? <time dateTime={value}>{date.format(parsed)}</time> : <span aria-label="Date unavailable">—</span>;
}

export function IntakeSection({ id, title, icon, detail, children }: {
  id: string;
  title: string;
  icon: ReactNode;
  detail?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}
      className={`scroll-mt-24 rounded-2xl border border-gray-200 bg-white ${styles.section}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#eaf5f0] text-[#17664c]" aria-hidden="true">{icon}</span>
          <h2 id={`${id}-title`} className="font-lexend text-base font-semibold tracking-tight text-gray-900 sm:text-lg">
            {title}
          </h2>
        </div>
        {detail && <span className="text-xs font-medium text-gray-600">{detail}</span>}
      </header>
      {children}
    </section>
  );
}

export function IntakeFeedback({ icon, title, detail, action, state }: {
  icon: ReactNode;
  title: string;
  detail?: string;
  action?: ReactNode;
  state?: 'loading' | 'error';
}) {
  return (
    <div role={state === 'error' ? 'alert' : state === 'loading' ? 'status' : undefined}
      className="flex flex-col items-center border-t border-gray-100 px-5 py-9 text-center">
      <span aria-hidden="true" className="mb-3 grid size-10 place-items-center rounded-full bg-gray-50 text-gray-600">
        {state === 'error' ? <PiWarningCircle size={22} /> : icon}
      </span>
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      {detail && <p className="mt-1 max-w-prose text-sm text-gray-600">{detail}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const secondaryAction = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#17664c] disabled:opacity-50';

export function IntakePagination({ label, page, pageCount, hasNext, loading, onPageChange }: {
  label: string;
  page: number;
  pageCount?: number;
  hasNext: boolean;
  loading?: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 sm:px-6">
      <p className="text-xs font-medium tabular-nums text-gray-600">Page {page}{pageCount ? ` of ${pageCount}` : ''}</p>
      <div className="flex gap-2">
        <button type="button" disabled={loading || page === 1} onClick={() => onPageChange(page - 1)} className={secondaryAction}>
          <PiCaretLeft aria-hidden="true" /> Previous
        </button>
        <button type="button" disabled={loading || !hasNext} onClick={() => onPageChange(page + 1)} className={secondaryAction}>
          Next <PiCaretRight aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
