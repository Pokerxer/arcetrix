import { useState } from 'react';
import { PiArrowsClockwise } from 'react-icons/pi';
import type {
  ProfitCurrency,
  WarehouseProfitScope,
} from '@/services/warehouseProfit.service';
import { validAnalysisDateRange } from './warehouse-scope';
import { SUPPORTED_CURRENCY_CODES, getCurrencyCode } from '@/lib/currency';

const currencies = SUPPORTED_CURRENCY_CODES;
const lagosDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' });
const displayDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function pastWarehouseYear(
  now = new Date(),
  currency: ProfitCurrency = getCurrencyCode()
): WarehouseProfitScope {
  const end = lagosDay.format(now);
  const [year, month, day] = end.split('-').map(Number);
  const firstYear = year - 1;
  const maxDay = new Date(Date.UTC(firstYear, month, 0)).getUTCDate();
  const start = new Date(Date.UTC(firstYear, month - 1, Math.min(day, maxDay)))
    .toISOString()
    .slice(0, 10);
  return { start, end, currency };
}

export function sameWarehouseScope(
  left: WarehouseProfitScope,
  right: WarehouseProfitScope
) {
  return (
    left.start === right.start &&
    left.end === right.end &&
    left.currency === right.currency
  );
}

export function validWarehouseScope(
  scope?: WarehouseProfitScope
): scope is WarehouseProfitScope {
  return Boolean(
    scope &&
    currencies.includes(scope.currency) &&
    validAnalysisDateRange(scope.start, scope.end)
  );
}

export function formatWarehouseScope({
  start,
  end,
  currency,
}: WarehouseProfitScope) {
  return `${displayDay.format(new Date(start))} – ${displayDay.format(new Date(end))} · ${currency}`;
}

const fieldClass =
  'min-w-0 w-full rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-sm text-gray-900 outline-none focus-visible:border-[#b20202] focus-visible:ring-1 focus-visible:ring-[#b20202]';
const actionClass =
  'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40';

function readRange(form: HTMLFormElement): WarehouseProfitScope {
  const fields = new FormData(form);
  return {
    start: String(fields.get('start') ?? ''),
    end: String(fields.get('end') ?? ''),
    currency: fields.get('currency') as ProfitCurrency,
  };
}

export function WarehouseReportRange({
  value,
  loading,
  onApply,
  onRefresh,
}: {
  value: WarehouseProfitScope;
  loading: boolean;
  onApply: (scope: WarehouseProfitScope) => void;
  onRefresh: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const valid = validWarehouseScope(draft);

  return (
    <form
      aria-label="Custom range settings"
      className="mt-1 space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3"
      onChange={(event) => setDraft(readRange(event.currentTarget))}
      onSubmit={(event) => {
        event.preventDefault();
        const range = readRange(event.currentTarget);
        if (validWarehouseScope(range)) onApply(range);
        else setDraft(range);
      }}
    >
      <p className="text-xs text-gray-600">Report dates use Lagos time.</p>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-xs font-medium text-gray-700">
          From
          <input
            type="date"
            name="start"
            required
            defaultValue={value.start}
            max={draft.end || undefined}
            className={fieldClass}
          />
        </label>
        <label className="grid min-w-0 gap-1 text-xs font-medium text-gray-700">
          To
          <input
            type="date"
            name="end"
            required
            defaultValue={value.end}
            min={draft.start || undefined}
            className={fieldClass}
          />
        </label>
      </div>
      <label className="grid gap-1 text-xs font-medium text-gray-700">
        Currency
        <select name="currency" defaultValue={value.currency} className={fieldClass}>
          {currencies.map((currency) => (
            <option key={currency}>{currency}</option>
          ))}
        </select>
      </label>
      {!valid && (
        <p className="text-xs text-red-700" role="status">
          Enter a valid start and end date in order.
        </p>
      )}
      <button
        type="submit"
        disabled={!valid}
        className="min-h-9 w-full rounded-lg bg-[#b20202] px-3 py-2 text-xs font-semibold text-white hover:bg-[#8b0101] disabled:opacity-40"
      >
        Apply range
      </button>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={actionClass}
          onClick={() => onApply(pastWarehouseYear(new Date(), draft.currency))}
        >
          Past year
        </button>
        <button
          type="button"
          className={actionClass}
          disabled={loading}
          onClick={onRefresh}
        >
          <PiArrowsClockwise aria-hidden="true" /> Refresh current range
        </button>
      </div>
    </form>
  );
}
