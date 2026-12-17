'use client';

// P1 — Pickup queue. Rows show order ID, window, item count, total only (no
// customer name). Refreshes every 30s while visible; one request at a time.

import { useCallback, useEffect, useRef, useState } from 'react';
import { PiArrowClockwiseDuotone, PiCaretRightBold } from 'react-icons/pi';
import { pickupApi } from './api';
import { formatMinor, formatWindow, isOverdue } from './format';
import { messageForError } from './messages';
import {
  MessageCard,
  Pill,
  SecondaryButton,
  StateChip,
  focusRing,
} from './pickup-ui';
import type { QueueResponse, QueueTab } from './types';
import { QUEUE_TABS } from './types';
import type { PickupCtx } from './use-pickup-context';

const TAB_LABEL: Record<QueueTab, string> = {
  needs_confirmation: 'Needs confirmation',
  ready: 'Ready for pickup',
  awaiting_payment: 'Awaiting payment',
  paid: 'Paid / Ready to hand over',
  history: 'History',
};
const ATTENTION: QueueTab[] = ['needs_confirmation', 'paid'];
const TAB_HINT: Partial<Record<QueueTab, string>> = {
  needs_confirmation: 'Tap an order to confirm or decline.',
  paid: 'Paid orders never expire. Hand them over when the customer arrives.',
};
const REFRESH_MS = 30_000;

export function PickupQueue({
  ctx,
  online,
  onOpen,
  refreshKey,
}: {
  ctx: PickupCtx;
  online: boolean;
  onOpen: (id: string) => void;
  refreshKey: number;
}) {
  const [tab, setTab] = useState<QueueTab>('needs_confirmation');
  const [data, setData] = useState<QueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const inFlight = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    setLoading(true);
    try {
      const next = await pickupApi.listOrders(
        { ...ctx, signal: controller.signal },
        tab
      );
      if (controller.signal.aborted) return;
      setData(next);
      setError(null);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e);
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setLoading(false);
      }
    }
  }, [ctx, tab]);

  useEffect(() => {
    setData((prev) => (prev ? { ...prev, orders: [] } : prev));
    void load();
    return () => inFlight.current?.abort();
  }, [load, refreshKey]);

  // Background refresh: chained timeout, skipped while a load runs or the tab is hidden.
  useEffect(() => {
    if (!online) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (!inFlight.current && document.visibilityState === 'visible')
          void load();
        schedule();
      }, REFRESH_MS);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [load, online]);

  const now = Date.now();
  const orders = data?.orders ?? [];

  return (
    <section
      aria-label="Pickup orders"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div
        role="tablist"
        aria-label="Pickup queue"
        className="flex overflow-x-auto border-b border-gray-200 bg-white"
      >
        {QUEUE_TABS.map((t) => {
          const count = data?.counts?.[t] ?? 0;
          const attention = ATTENTION.includes(t) && count > 0;
          const active = t === tab;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t)}
              className={`min-h-14 shrink-0 border-b-2 px-4 text-sm font-semibold ${focusRing} ${
                active
                  ? 'border-[#b20202] text-[#b20202]'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {TAB_LABEL[t]}
              <span className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-gray-100 px-1.5 text-xs text-gray-700">
                {data ? count : '…'}
              </span>
              {attention && (
                <span
                  aria-label="needs attention"
                  className="ml-1 inline-block h-2 w-2 rounded-full bg-[#b20202]"
                />
              )}
            </button>
          );
        })}
        <div className="ml-auto flex items-center px-2">
          <SecondaryButton
            onClick={() => void load()}
            disabled={!online}
            busy={loading}
            aria-label="Refresh queue"
          >
            <PiArrowClockwiseDuotone className="inline h-5 w-5" aria-hidden />{' '}
            Refresh
          </SecondaryButton>
        </div>
      </div>

      <div
        role="tabpanel"
        aria-label={TAB_LABEL[tab]}
        className="flex-1 overflow-y-auto p-3 sm:p-4"
      >
        {error != null && (
          <div className="mb-3">
            <MessageCard message={messageForError(error)}>
              <SecondaryButton onClick={() => void load()} disabled={!online}>
                Retry
              </SecondaryButton>
            </MessageCard>
          </div>
        )}
        {loading && !data && (
          <p className="p-6 text-center text-gray-500">
            Loading pickup orders…
          </p>
        )}
        {data && orders.length === 0 && !loading && (
          <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
            Nothing here right now. New pickup reservations appear here
            automatically.
          </p>
        )}
        {orders.length > 0 && (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {orders.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => onOpen(o.id)}
                  className={`flex min-h-[72px] w-full flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 text-left hover:bg-gray-50 ${focusRing}`}
                >
                  <span className="min-w-32 font-mono text-base font-semibold text-gray-900">
                    {o.number}
                  </span>
                  <span className="min-w-40 text-sm text-gray-700">
                    {formatWindow(o.pickupWindow)}
                  </span>
                  <span className="text-sm text-gray-700">
                    {o.itemCount} {o.itemCount === 1 ? 'item' : 'items'}
                  </span>
                  <span className="text-base font-semibold text-gray-900">
                    {formatMinor(o.totalMinor)}
                  </span>
                  <span className="ml-auto flex items-center gap-2">
                    {(o.state === 'paid' || o.state === 'paid_uncollected') &&
                    isOverdue(o.pickupWindow, now) ? (
                      <Pill tone="warning">Overdue — follow up</Pill>
                    ) : (
                      <StateChip state={o.state} />
                    )}
                    <PiCaretRightBold
                      aria-hidden
                      className="h-4 w-4 text-gray-400"
                    />
                  </span>
                  {o.note && (
                    <span className="w-full text-sm text-gray-500">
                      {o.note}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {TAB_HINT[tab] && orders.length > 0 && (
          <p className="mt-3 text-sm text-gray-500">{TAB_HINT[tab]}</p>
        )}
      </div>
    </section>
  );
}
