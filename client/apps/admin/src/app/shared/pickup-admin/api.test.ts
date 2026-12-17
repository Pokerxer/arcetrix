import { afterEach, describe, expect, test, vi } from 'vitest';
import { pickupAdminApi, pickupAdminRequest } from './api';
import { PickupApiError } from './errors';

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fn);
  return fn;
}
afterEach(() => vi.unstubAllGlobals());

describe('pickupAdminRequest', () => {
  test('sends bearer token, JSON body and returns data', async () => {
    const fetchMock = mockFetch(200, { success: true, data: { ok: 1 } });
    await expect(pickupAdminApi.enableBranch('tok', 't1', 's1', { reason: 'pilot' })).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/admin\/pickup\/tenants\/t1\/branches\/s1\/enable$/);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body as string)).toEqual({ reason: 'pilot' });
  });
  test('409 BRANCH_CHECKS_FAILED keeps checks on the thrown error', async () => {
    const checks = [{ key: 'hours', ok: false, label: 'Pickup hours' }];
    mockFetch(409, { success: false, code: 'BRANCH_CHECKS_FAILED', message: 'Blocked', checks });
    const error = (await pickupAdminApi.enableBranch('tok', 't1', 's1', { reason: 'r' }).catch((e: unknown) => e)) as PickupApiError;
    expect(error).toBeInstanceOf(PickupApiError);
    expect(error.status).toBe(409);
    expect(error.code).toBe('BRANCH_CHECKS_FAILED');
    expect(error.checks).toEqual(checks);
  });
  test('missing data and missing token are errors', async () => {
    mockFetch(200, { success: true });
    await expect(pickupAdminRequest('tok', '/admin/pickup/config')).rejects.toMatchObject({ code: 'INCOMPLETE_RESPONSE' });
    const fetchMock = mockFetch(200, { success: true, data: {} });
    await expect(pickupAdminRequest('', '/admin/pickup/config')).rejects.toMatchObject({ code: 'NO_SESSION' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  test('the client exposes no mark-paid call', () => {
    expect(Object.keys(pickupAdminApi).some((k) => /paid|settle/i.test(k))).toBe(false);
  });
});
