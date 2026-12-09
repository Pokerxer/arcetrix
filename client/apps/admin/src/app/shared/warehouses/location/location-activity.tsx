'use client';

// Transfers / Purchases / Sales tabs of a location: the 20 most recent records
// from the existing list endpoints, narrowed to this location
// (?warehouse= on transfers and purchase orders; per-register ?shopId= on POS orders).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { posApi } from '@/app/shared/point-of-sale/api';
import { routes } from '@/config/routes';
import { stockTransferService } from '@/services/stockTransfer.service';
import { purchaseOrderService } from '@/services/purchaseOrder.service';
import type { LocationRegister } from '@/services/location-summary.service';
import { getCurrencySymbol } from '@/lib/currency';

type Kind = 'transfers' | 'purchases' | 'sales';
type Row = { id: string; href: string; number: string; detail: string; status?: string; amount?: number; date?: string };

const LIMIT = 20;
const naira = (value: number) => `${getCurrencySymbol()}${value.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
const refName = (ref: unknown) => (typeof ref === 'object' && ref && 'name' in ref ? String((ref as { name: string }).name) : '—');
const refId = (ref: unknown) => (typeof ref === 'object' && ref && '_id' in ref ? String((ref as { _id: string })._id) : String(ref));

async function loadRows(kind: Kind, token: string, warehouseId: string, shopId: string): Promise<Row[]> {
  if (kind === 'transfers') {
    const { data } = await stockTransferService.list(token, { warehouse: warehouseId, limit: LIMIT });
    return data.map(transfer => {
      const outgoing = refId(transfer.sourceWarehouse) === warehouseId;
      return {
        id: transfer._id, href: routes.eCommerce.stockTransferDetails(transfer._id), number: transfer.transferNumber,
        detail: outgoing ? `Out to ${refName(transfer.destinationWarehouse)}` : `In from ${refName(transfer.sourceWarehouse)}`,
        status: transfer.status, date: transfer.createdAt,
      };
    });
  }
  if (kind === 'purchases') {
    const { data } = await purchaseOrderService.getPurchaseOrders(token, { warehouse: warehouseId, limit: LIMIT });
    return data.map(order => ({
      id: order._id, href: routes.eCommerce.purchaseDetails(order._id), number: order.poNumber,
      detail: [order.vendorName || refName(order.vendor), `${order.items?.length ?? 0} line(s)`].join(' · '), status: order.status,
      date: (order as { createdAt?: string }).createdAt,
    }));
  }
  if (!shopId) return [];
  const { data } = await posApi.getAllOrders(token, { shopId, limit: LIMIT });
  return data.map(order => ({
    id: order._id, href: routes.pos.orders, number: order.orderNumber,
    detail: order.paymentMethod, amount: order.total, date: order.placedAt || order.createdAt,
  }));
}

const EMPTY: Record<Kind, string> = {
  transfers: 'No transfers into or out of this location yet.',
  purchases: 'No purchase orders deliver to this location yet.',
  sales: 'No POS sales on this register yet.',
};

export default function LocationActivity({ kind, token, warehouseId, registers }: {
  kind: Kind;
  token: string;
  warehouseId: string;
  registers: LocationRegister[];
}) {
  const [shopId, setShopId] = useState(registers[0]?.shopId ?? '');
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!shopId && registers[0]) setShopId(registers[0].shopId);
  }, [registers, shopId]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setRows(undefined);
    setError('');
    loadRows(kind, token, warehouseId, shopId)
      .then(result => { if (!cancelled) setRows(result); })
      .catch(failure => { if (!cancelled) setError(failure instanceof Error ? failure.message : 'Could not load'); });
    return () => { cancelled = true; };
  }, [kind, token, warehouseId, shopId]);

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5">
      {kind === 'sales' && registers.length > 1 && (
        <label className="mb-4 block max-w-xs text-sm font-medium">
          Register
          <select className="mt-1 block w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2"
            value={shopId} onChange={event => setShopId(event.target.value)}>
            {registers.map(register => <option key={register.shopId} value={register.shopId}>{register.name}</option>)}
          </select>
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!rows && !error && <p role="status" className="text-sm text-gray-500">Loading…</p>}
      {rows?.length === 0 && <p className="text-sm text-gray-500">{EMPTY[kind]}</p>}
      {rows && rows.length > 0 && (
        <ul className="divide-y divide-gray-100">
          {rows.map(row => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div className="min-w-0">
                <Link href={row.href} className="font-semibold text-gray-900 hover:text-[#b20202]">{row.number}</Link>
                <p className="truncate text-xs capitalize text-gray-500">{row.detail}</p>
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-500">
                {row.status && <span className="rounded-full bg-gray-100 px-2 py-0.5 capitalize">{row.status.replace(/_/g, ' ')}</span>}
                {typeof row.amount === 'number' && <span className="tabular-nums text-gray-900">{naira(row.amount)}</span>}
                {row.date && <span>{new Date(row.date).toLocaleDateString('en-NG')}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length === LIMIT && <p className="mt-3 text-xs text-gray-400">Showing the {LIMIT} most recent.</p>}
    </section>
  );
}
