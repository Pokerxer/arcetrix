import { afterEach, expect, it, vi } from 'vitest';
import { getWarehouseProfitEvents } from './warehouseProfit.service';

const period = {
  start: '2026-12-01',
  end: '2026-12-06',
  currency: 'NGN',
} as const;
const event = {
  channel: 'transfer',
  documentType: 'transfer',
  documentId: 'transfer',
  reference: 'TR-1',
  product: 'Wine',
  variant: '',
  sku: 'W1',
  date: '2026-12-06T12:00:00Z',
  currency: 'NGN',
  quantity: 1,
  revenue: 11500000,
  cost: 10000000,
  tax: 862500,
};

afterEach(() => vi.unstubAllGlobals());

it('requests the exact warehouse, timeframe, currency and full workspace using the current JWT', async () => {
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ success: true, data: { events: [event] } }),
  });
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  const result = await getWarehouseProfitEvents(
    'source/region',
    'jwt',
    period,
    signal
  );
  expect(result.events).toEqual([event]);
  const [url, options] = fetcher.mock.calls[0];
  expect(new URL(url).pathname).toBe(
    '/api/warehouses/source%2Fregion/profit-analysis'
  );
  expect(Object.fromEntries(new URL(url).searchParams)).toEqual({
    ...period,
    view: 'workspace',
  });
  expect(options).toEqual({ headers: { Authorization: 'Bearer jwt' }, signal });
});

it.each([
  undefined,
  { rows: [event] },
  { events: [{ ...event, currency: 'USD' }] },
  { events: [{ ...event, tax: 8625.1 }] },
  { events: [{ ...event, date: 'not a date' }] },
])(
  'rejects a response that would yield unreliable figures: %j',
  async (data) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      })
    );
    await expect(
      getWarehouseProfitEvents('source', 'jwt', period)
    ).rejects.toThrow('The warehouse report returned invalid activity.');
  }
);
