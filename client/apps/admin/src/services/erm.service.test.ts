import { afterEach, expect, test, vi } from 'vitest';
import { cancelSubscription, getErmStatus, getKorapayQuote, startKorapayCheckout, verifyKorapayPayment } from './erm.service';
afterEach(() => vi.unstubAllGlobals());
test('cancellation reports a rejected request instead of false success', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: false,
      json: async () => ({ message: 'Billing manager required' }),
    }))
  );
  await expect(cancelSubscription('token')).rejects.toThrow(
    'Billing manager required'
  );
});
test('a non-JSON cancellation failure still produces a useful error', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: false,
      json: async () => {
        throw new Error('invalid json');
      },
    }))
  );
  await expect(cancelSubscription('token')).rejects.toThrow(
    'Failed to cancel subscription'
  );
});
test('status network failures return unavailable without crashing the dashboard', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new Error('offline');
    })
  );
  await expect(getErmStatus('token')).resolves.toBeNull();
});

test('pending plan lookup reports HTTP failures instead of enabling competing changes', async () => {
  const { getPendingPlanChange } = await import('./erm.service');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: false,
      json: async () => ({ message: 'Temporarily unavailable' }),
    }))
  );
  await expect(getPendingPlanChange('token')).rejects.toThrow(
    'Temporarily unavailable'
  );
});
test('pending plan lookup distinguishes no scheduled change', async () => {
  const { getPendingPlanChange } = await import('./erm.service');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ data: null }) }))
  );
  await expect(getPendingPlanChange('token')).resolves.toBeNull();
});

test('korapay quote sends plan, months and only non-zero add-ons', async () => {
  const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ data: { amount: 327000 } }) }));
  vi.stubGlobal('fetch', fetcher);
  const quote = await getKorapayQuote({ planKey: 'pro', months: 3, addOns: { extra_shop: 2, extra_warehouse: 0 } }, 't');
  expect(quote.amount).toBe(327000);
  const url = String((fetcher.mock.calls[0] as unknown[])[0]);
  expect(url).toContain('/api/erm/korapay/quote?');
  expect(url).toContain('planKey=pro');
  expect(url).toContain('months=3');
  expect(url).toContain('extra_shop=2');
  expect(url).not.toContain('extra_warehouse');
});
test('korapay checkout posts the selection, never an amount', async () => {
  const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ data: { authorizationUrl: 'https://kora', reference: 'DHERM-1', amount: 15000 } }) }));
  vi.stubGlobal('fetch', fetcher);
  await startKorapayCheckout({ planKey: 'starter', months: 1 }, 't');
  const init = (fetcher.mock.calls[0] as unknown[])[1] as RequestInit;
  expect(init.method).toBe('POST');
  expect(JSON.parse(String(init.body))).toEqual({ planKey: 'starter', months: 1 });
});
test('korapay verify surfaces the server refusal message', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ message: 'Payment not found' }) })));
  await expect(verifyKorapayPayment('DHERM-x', 't')).rejects.toThrow('Payment not found');
});
