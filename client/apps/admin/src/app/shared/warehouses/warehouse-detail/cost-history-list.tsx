'use client';

// "Cost history" block on the drawer's History tab: every priced arrival at
// this warehouse (purchase, opening stock, transfer in), newest first, with
// the change against the previous arrival.

import type { WarehouseLinePricing } from '@/services/warehouseLinePricing.service';
import { COST_SOURCE_LABEL, costChanges } from './line-pricing-utils';
import { CostSourceRef, fmtDate, fmtMoney } from './line-pricing-format';
import { packsOf } from './pack-qty';

const SOURCE_CLS = {
  purchase: 'bg-green-50 text-green-700',
  opening: 'bg-gray-100 text-gray-600',
  transfer: 'bg-blue-50 text-blue-700',
} as const;

export default function CostHistoryList({
  pricing,
  currency,
  unitsPerPack,
}: {
  pricing: WarehouseLinePricing | null;
  currency: string;
  unitsPerPack?: number;
}) {
  const history = pricing?.cost.history ?? [];
  if (!pricing || history.length === 0) return null;
  const changes = costChanges(history);
  return (
    <section>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
        Cost history · this warehouse
      </p>
      <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
        {history.map((entry, i) => {
          const change = changes[i];
          const packs = packsOf(entry.quantity, unitsPerPack);
          return (
            <li
              key={entry.id}
              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3 py-2 text-xs"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${SOURCE_CLS[entry.source]}`}
              >
                {COST_SOURCE_LABEL[entry.source]}
              </span>
              <b className="tabular-nums text-gray-900">
                {fmtMoney(entry.unitCost, currency)}
              </b>
              {change !== null && Math.abs(change) >= 0.01 && (
                <span
                  className={`tabular-nums ${change > 0 ? 'text-red-500' : 'text-green-600'}`}
                >
                  {change > 0 ? '▲' : '▼'}{' '}
                  {fmtMoney(Math.abs(change), currency)}
                </span>
              )}
              <span className="text-gray-400">
                × {entry.quantity.toLocaleString()}
                {packs ? ` (${packs})` : ''}
              </span>
              <span className="ml-auto text-gray-400">
                <CostSourceRef entry={entry} /> · {fmtDate(entry.date)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
