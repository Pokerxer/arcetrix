import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { JWT } from 'next-auth/jwt';

/**
 * The admin signs in server-side, so it forwards the browser's user-agent/IP
 * to the API (sign-in, MFA completion, token refresh) with the shared secret.
 * The API side, and that spoofed headers are ignored there, is pinned in
 * server/__tests__/clientForwarding.test.js.
 */

const incoming = vi.hoisted(() => ({
  value: null as Headers | null,
}));
vi.mock('next/headers', () => ({
  headers: async () => {
    if (!incoming.value) throw new Error('outside a request scope');
    return incoming.value;
  },
}));

import { clientForwardHeaders } from './client-forwarding';
import { authOptions } from './auth-options';

const SECRET = 'forward-secret-0123456789abcdefghijklmnop';
const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

type AuthorizeFn = (credentials: Record<string, string>) => Promise<unknown>;
function authorizeFor(id: string): AuthorizeFn {
  const provider = authOptions.providers.find(
    (p) => (p as { options?: { id?: string } }).options?.id === id
  ) as { options: { authorize: AuthorizeFn } };
  return provider.options.authorize;
}

function stubFetch(data: Record<string, unknown>) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
    ok: true,
    headers: { get: () => 'application/json' },
    json: async () => ({ success: true, data }),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const sentHeaders = (fetchMock: ReturnType<typeof stubFetch>, call = 0) =>
  (fetchMock.mock.calls[call][1]?.headers ?? {}) as Record<string, string>;

const ADMIN = {
  _id: 'u1',
  id: 'u1',
  email: 'owner@example.com',
  firstName: 'O',
  lastName: 'W',
  role: 'tenant_admin',
};

beforeEach(() => {
  incoming.value = new Headers({
    'user-agent': CHROME,
    'x-forwarded-for': '102.89.34.10, 10.0.0.1',
  });
  vi.stubEnv('AUTH_CLIENT_FORWARD_SECRET', SECRET);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  incoming.value = null;
});

describe('clientForwardHeaders', () => {
  test('sends the browser UA, the first forwarded IP and the secret', async () => {
    expect(await clientForwardHeaders()).toEqual({
      'x-client-forward-secret': SECRET,
      'x-client-user-agent': CHROME,
      'x-client-ip': '102.89.34.10',
    });
  });

  test('prefers x-real-ip and caps lengths', async () => {
    incoming.value = new Headers({
      'user-agent': 'a'.repeat(2000),
      'x-real-ip': '41.58.1.2',
      'x-forwarded-for': '9.9.9.9',
    });
    const out = await clientForwardHeaders();
    expect(out['x-client-ip']).toBe('41.58.1.2');
    expect(out['x-client-user-agent']).toHaveLength(512);
  });

  test('sends nothing without a (long enough) secret', async () => {
    vi.stubEnv('AUTH_CLIENT_FORWARD_SECRET', '');
    expect(await clientForwardHeaders()).toEqual({});
    vi.stubEnv('AUTH_CLIENT_FORWARD_SECRET', 'short');
    expect(await clientForwardHeaders()).toEqual({});
  });

  test('sends nothing outside a request scope', async () => {
    incoming.value = null;
    expect(await clientForwardHeaders()).toEqual({});
  });
});

describe('the three API calls carry the browser values', () => {
  test('password sign-in', async () => {
    const fetchMock = stubFetch({
      user: ADMIN,
      token: 't',
      refreshToken: 'r',
    });
    await authorizeFor('credentials')({ email: 'a@b.co', password: 'x' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/login$/);
    expect(sentHeaders(fetchMock)).toMatchObject({
      'Content-Type': 'application/json',
      'x-client-user-agent': CHROME,
      'x-client-ip': '102.89.34.10',
      'x-client-forward-secret': SECRET,
    });
  });

  test('MFA completion', async () => {
    const fetchMock = stubFetch({
      user: ADMIN,
      token: 't',
      refreshToken: 'r',
      mfaToken: 'm',
    });
    await authorizeFor('mfa')({ pendingMfaToken: 'p', code: '123456' });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/mfa\/verify$/);
    expect(sentHeaders(fetchMock)['x-client-user-agent']).toBe(CHROME);
  });

  test('token refresh', async () => {
    const fetchMock = stubFetch({ token: 'new', refreshToken: 'new-r' });
    const payload = Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 10 })
    ).toString('base64');
    const jwt = authOptions.callbacks!.jwt!;
    await jwt({
      token: { accessToken: `h.${payload}.s`, refreshToken: 'old' } as JWT,
      user: undefined as never,
      account: null,
      trigger: undefined,
    } as Parameters<typeof jwt>[0]);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/refresh-token$/);
    expect(sentHeaders(fetchMock)).toMatchObject({
      'x-client-user-agent': CHROME,
      'x-client-ip': '102.89.34.10',
    });
  });

  test('no secret configured: the API calls are unchanged', async () => {
    vi.stubEnv('AUTH_CLIENT_FORWARD_SECRET', '');
    const fetchMock = stubFetch({ user: ADMIN, token: 't', refreshToken: 'r' });
    await authorizeFor('credentials')({ email: 'a@b.co', password: 'x' });
    expect(sentHeaders(fetchMock)).toEqual({
      'Content-Type': 'application/json',
    });
  });
});
