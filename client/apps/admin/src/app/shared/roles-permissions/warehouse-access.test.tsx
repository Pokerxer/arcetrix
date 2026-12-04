// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import WarehouseAccess from './warehouse-access';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('saves only the warehouse actions and role members explicitly selected by the owner', async () => {
  const data = {
    warehouses: [{ _id: 'north', name: 'North', code: 'N' }],
    people: [
      { _id: 'first', firstName: 'Ada', email: 'ada@example.test', customRole: 'buyers' },
      { _id: 'second', firstName: 'Emeka', email: 'emeka@example.test', customRole: 'buyers' },
    ],
    roles: [{ _id: 'buyers', name: 'Buyers' }],
    grants: [],
    actions: { 'stock:view': 'View stock', 'purchase:create': 'Create purchase orders' },
  };
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => ({
    ok: true, json: async () => ({ data }),
  }));
  vi.stubGlobal('fetch', fetch);
  render(<WarehouseAccess token="token" />);
  fireEvent.change(await screen.findByLabelText('Warehouse'), { target: { value: 'north' } });
  fireEvent.change(screen.getByLabelText('Person or role'), { target: { value: 'role:buyers' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Create purchase orders' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ada' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));

  await screen.findByText('Warehouse assignment saved.');
  await waitFor(() => {
    const write = fetch.mock.calls.find(([, options]) => options.method === 'PUT');
    expect(JSON.parse(write?.[1].body as string)).toEqual({
      warehouse: 'north', subjectType: 'role', subject: 'buyers',
      actions: ['purchase:create'], members: ['first'],
    });
  });
});

it('retries the same assignment after an owner confirms a two-factor challenge', async () => {
  const data = {
    warehouses: [{ _id: 'north', name: 'North', code: 'N' }],
    people: [{ _id: 'first', firstName: 'Ada', email: 'ada@example.test' }],
    roles: [], grants: [], actions: { 'stock:view': 'View stock' },
  };
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith('/mfa/step-up')) return { ok: true, json: async () => ({
      success: true, data: { mfaToken: 'fresh-proof' },
    }) };
    if (options.method === 'PUT' && new Headers(options.headers).get('x-mfa-token') !== 'fresh-proof') {
      return { ok: false, status: 403, json: async () => ({ message: 'MFA verification required.' }) };
    }
    return { ok: true, json: async () => ({ data }) };
  });
  vi.stubGlobal('fetch', fetch);
  render(<WarehouseAccess token="token" mfaToken="stale-proof" />);
  fireEvent.change(await screen.findByLabelText('Warehouse'), { target: { value: 'north' } });
  fireEvent.change(screen.getByLabelText('Person or role'), { target: { value: 'user:first' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'View stock' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));
  fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '123123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
  await screen.findByText('Warehouse assignment saved.');
  const writes = fetch.mock.calls.filter(([, options]) => options.method === 'PUT').map(([, options]) => options);
  expect(writes).toHaveLength(2);
  expect(writes[1].body).toBe(writes[0].body);
  expect(new Headers(writes[1].headers).get('x-mfa-token')).toBe('fresh-proof');
});

// Multi-shop Phase 4: the location page's Staff tab reuses this editor fixed
// to one location, with the location POS actions and an optional register list.
const posData = (grants: unknown[] = []) => ({
  warehouses: [{ _id: 'wuse', name: 'Wuse', code: 'W' }],
  people: [{ _id: 'ada', firstName: 'Ada', email: 'ada@example.test' }],
  roles: [], grants,
  actions: {
    'stock:view': 'View stock',
    'location:pos_sell': 'Sell on POS registers at this location',
    'location:pos_manage': 'Open, close and run cash on POS registers at this location',
  },
});
const registers = [{ shopId: 'retail', name: 'Retail', mode: 'retail' as const }, { shopId: 'bar', name: 'Wuse Bar', mode: 'retail' as const }];
function stubFetch(data: unknown) {
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => ({ ok: true, json: async () => ({ data }) }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
const putBody = (fetch: ReturnType<typeof stubFetch>): Record<string, unknown> =>
  JSON.parse(fetch.mock.calls.find(([, options]) => options.method === 'PUT')?.[1].body as string) as Record<string, unknown>;

it('fixed to one location, it saves location POS actions with the chosen registers', async () => {
  const fetch = stubFetch(posData());
  render(<WarehouseAccess token="token" warehouseId="wuse" registers={registers} />);
  expect(await screen.findByText(/first location POS assignment switches on till restriction/i)).toBeTruthy();
  expect(screen.queryByLabelText('Warehouse')).toBeNull();
  fireEvent.change(screen.getByLabelText('Person or role'), { target: { value: 'user:ada' } });
  expect(screen.queryByRole('checkbox', { name: 'Wuse Bar' })).toBeNull();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Sell on POS registers at this location' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Wuse Bar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));
  await screen.findByText('Warehouse assignment saved.');
  expect(putBody(fetch)).toEqual({
    warehouse: 'wuse', subjectType: 'user', subject: 'ada',
    actions: ['location:pos_sell'], members: [], registers: ['bar'],
  });
});

it('keeps a saved register restriction when edited where registers are not shown', async () => {
  const fetch = stubFetch(posData([{ warehouse: 'wuse', subjectType: 'user', subject: 'ada', actions: ['location:pos_sell'], members: [], registers: ['bar'] }]));
  render(<WarehouseAccess token="token" />);
  expect(await screen.findByText(/till restriction is on/i)).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Warehouse'), { target: { value: 'wuse' } });
  fireEvent.change(screen.getByLabelText('Person or role'), { target: { value: 'user:ada' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'View stock' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));
  await screen.findByText('Warehouse assignment saved.');
  expect(putBody(fetch).registers).toEqual(['bar']);
});
