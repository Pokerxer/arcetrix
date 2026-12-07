'use client';

// "Cost & price at this warehouse" — the drawer's pricing block. Headline cost
// is what THIS warehouse LAST paid (last arrival → open-lot average → product
// cost); headline price is what it LAST sold for (→ list price). Averages stay
// as secondary rows; stock value uses the open-lot average and says so.
// Each figure says which basis it used, so a fallback is never mistaken for
// the warehouse's own number.

import Link from 'next/link';
import type {
  SoldTotals,
  WarehouseLinePricing,
} from '@/services/warehouseLinePricing.service';
import { routes } from '@/config/routes';
import { COST_SOURCE_LABEL, pricingSummary } from './line-pricing-utils';
import { CostSourceRef, fmtMoney, fmtDate } from './line-pricing-format';
import { packsOf } from './pack-qty';

const COST_BASIS_HINT = {
  last: 'last cost here',
  lots: 'average of stock on hand — no priced arrival here',
  product: 'product cost — no cost recorded here',
} as const;

const PRICE_BASIS_HINT = {
  last: 'last sale here, ex tax',
  list: 'list price — no sale here in the last year',
} as const;

const MARGIN_COST_LABEL = {
  last: 'last cost',
  lots: 'average cost',
  product: 'product cost',
} as const;

const VALUE_BASIS_HINT = {
  lots: 'on hand × average lot cost',
  last: 'on hand × last cost',
  product: 'on hand × product cost',
} as const;

export default function LinePricingSection({
  pricing,
  loading,
  failed,
  listCost,
  listPrice,
  onHand,
  unitsPerPack,
  currency,
}: {
  pricing: WarehouseLinePricing | null;
  loading: boolean;
  failed: boolean;
  listCost: number;
  listPrice: number;
  onHand: number;
  unitsPerPack?: number;
  currency: string;
}) {
  const s = pricingSummary(pricing, listCost, listPrice, onHand);
  const last = pricing?.cost.last ?? null;
  const sales = pricing?.sales ?? null;
  const money = (v: number) => fmtMoney(v, currency);
  const qty = (units: number, noun = 'units') => {
    const packs = packsOf(units, unitsPerPack);
    return `${units.toLocaleString()} ${noun}${packs ? ` (${packs})` : ''}`;
  };

  return (
    <section>
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
        Cost &amp; price at this warehouse
      </p>
      <div className="space-y-3 rounded-xl border border-gray-100 p-4">
        {loading && (
          <p className="text-xs text-gray-400" role="status">
            Loading this warehouse&apos;s costs and sales…
          </p>
        )}
        {failed && (
          <p className="text-xs text-amber-600" role="alert">
            Couldn&apos;t load this warehouse&apos;s figures — showing product
            prices.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Figure
            label="Warehouse cost"
            value={money(s.unitCost)}
            hint={COST_BASIS_HINT[s.costBasis]}
          />
          <Figure
            label="Selling price"
            value={money(s.unitPrice)}
            hint={PRICE_BASIS_HINT[s.priceBasis]}
          />
        </div>

        {pricing && pricing.cost.uncostedUnits > 0 && (
          <p className="text-[11px] text-amber-600">
            {pricing.cost.uncostedUnits.toLocaleString()} unit
            {pricing.cost.uncostedUnits === 1 ? '' : 's'} on hand ha
            {pricing.cost.uncostedUnits === 1 ? 's' : 've'} no recorded cost.
          </p>
        )}

        <dl className="space-y-1.5 border-t border-gray-100 pt-3 text-xs">
          <Row label="Last cost">
            {last ? (
              <>
                <b className="tabular-nums text-gray-900">
                  {money(last.unitCost)}
                </b>
                <span className="text-gray-400">
                  {' '}
                  × {qty(last.quantity)} · {COST_SOURCE_LABEL[last.source]}{' '}
                  <CostSourceRef entry={last} /> · {fmtDate(last.date)}
                </span>
              </>
            ) : (
              <span className="text-gray-400">No priced arrival here</span>
            )}
          </Row>
          {pricing?.cost.averageCost != null && pricing.cost.averageCost > 0 && (
            <Row label="Average cost (on hand)">
              <b className="tabular-nums text-gray-900">
                {money(pricing.cost.averageCost)}
              </b>
              <span className="text-gray-400">
                {' '}
                · {qty(pricing.cost.costedUnits)}
              </span>
            </Row>
          )}
          <Row label="List price">
            <b className="tabular-nums text-gray-900">{money(listPrice)}</b>
          </Row>
          {sales && sales.unitsSold > 0 ? (
            <>
              <SoldRow
                label={`Sold to customers (${sales.days}d)`}
                totals={sales.customers}
                money={money}
                qty={qty}
              />
              <SoldRow
                label={`Sold by transfer (${sales.days}d)`}
                totals={sales.transfers}
                money={money}
                qty={qty}
              />
            </>
          ) : (
            <Row label={`Sold here (${sales?.days ?? 30} days)`}>
              <span className="text-gray-400">No sales</span>
            </Row>
          )}
          {sales?.lastSale && (
            <Row label="Last sold">
              <b className="tabular-nums text-gray-900">
                {money(sales.lastSale.unitPrice)}
              </b>
              <span className="text-gray-400">
                {' '}
                × {qty(sales.lastSale.quantity)} ·{' '}
                <LastSaleRef sale={sales.lastSale} /> ·{' '}
                {fmtDate(sales.lastSale.date)}
              </span>
            </Row>
          )}
        </dl>

        <div className="flex items-center justify-between border-t border-gray-100 pt-3">
          <span className="text-xs text-gray-500">
            Margin per unit{' '}
            <span className="text-gray-300">
              ({s.priceBasis === 'last' ? 'last sale' : 'list price'} −{' '}
              {MARGIN_COST_LABEL[s.costBasis]})
            </span>
            {s.marginPct !== null && (
              <span
                className={`ml-1 font-semibold ${s.margin >= 0 ? 'text-green-600' : 'text-red-500'}`}
              >
                ({s.margin >= 0 ? '+' : ''}
                {s.marginPct.toFixed(1)}%)
              </span>
            )}
          </span>
          <b
            className={`tabular-nums ${s.margin >= 0 ? 'text-green-700' : 'text-red-600'}`}
          >
            {money(s.margin)}
          </b>
        </div>
        <div className="flex items-center justify-between border-t border-gray-100 pt-2">
          <span className="text-xs text-gray-500">
            Stock value{' '}
            <span className="text-gray-300">
              ({VALUE_BASIS_HINT[s.stockValueBasis]})
            </span>
          </span>
          <b className="tabular-nums text-gray-900">{money(s.stockValue)}</b>
        </div>
      </div>
    </section>
  );
}

function Figure({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-lg bg-gray-50/70 px-3 py-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
        {label}
      </p>
      <p className="mt-0.5 text-lg font-bold tabular-nums text-gray-900">
        {value}
      </p>
      <p className="text-[11px] text-gray-400">{hint}</p>
    </div>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-gray-500">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

function SoldRow({
  label,
  totals,
  money,
  qty,
}: {
  label: string;
  totals: SoldTotals;
  money: (v: number) => string;
  qty: (units: number) => string;
}) {
  if (totals.unitsSold <= 0 || totals.averagePrice == null) return null;
  return (
    <Row label={label}>
      <b className="tabular-nums text-gray-900">{money(totals.averagePrice)}</b>
      <span className="text-gray-400">
        {' '}
        avg · {qty(totals.unitsSold)}
      </span>
    </Row>
  );
}

type LastSale = NonNullable<WarehouseLinePricing['sales']['lastSale']>;

function LastSaleRef({ sale }: { sale: LastSale }) {
  const cls = 'font-semibold text-[#b20202] hover:underline';
  if (sale.documentType === 'salesOrder' && sale.documentId) {
    return (
      <Link
        href={routes.eCommerce.salesDetails(sale.documentId)}
        className={cls}
      >
        {sale.reference || 'Sales order'}
      </Link>
    );
  }
  if (sale.documentType === 'transfer' && sale.documentId) {
    return (
      <>
        <Link
          href={routes.eCommerce.stockTransferDetails(sale.documentId)}
          className={cls}
        >
          {sale.reference || 'Transfer'}
        </Link>
        {sale.destination ? ` to ${sale.destination}` : ''}
      </>
    );
  }
  return <>{sale.reference || 'POS sale'}</>;
}
