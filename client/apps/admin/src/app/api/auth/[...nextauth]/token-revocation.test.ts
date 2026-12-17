import { describe, expect, it, vi } from 'vitest';
import {
  LOOP_WINDOW_MS,
  createRevocationHandler,
  watchForRevokedTokens,
} from './token-revocation';

function setup(refreshResult: string | null | (() => Promise<string | null>)) {
  let clock = 1_000;
  let token = 'old';
  const signOut = vi.fn();
  const refresh = vi.fn(async () => {
    const next =
      typeof refreshResult === 'function' ? await refreshResult() : refreshResult;
    if (next) token = next;
    return next;
  });
  const handler = createRevocationHandler({
    refresh,
    signOut,
    currentToken: () => token,
    now: () => clock,
  });
  return { handler, refresh, signOut, tick: (ms: number) => (clock += ms) };
}

describe('token revocation handler', () => {
  it('refreshes once and keeps the session when a new token comes back', async () => {
    const { handler, refresh, signOut } = setup('new');
    await handler.onRevoked();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('signs out when the refresh fails or returns the same token', async () => {
    const failed = setup(null);
    await failed.handler.onRevoked();
    expect(failed.signOut).toHaveBeenCalledTimes(1);
    const same = setup('old');
    await same.handler.onRevoked();
    expect(same.signOut).toHaveBeenCalledTimes(1);
    const threw = setup(() => Promise.reject(new Error('network')));
    await threw.handler.onRevoked();
    expect(threw.signOut).toHaveBeenCalledTimes(1);
  });

  it('shares one refresh between concurrent 401s', async () => {
    const { handler, refresh } = setup('new');
    await Promise.all([handler.onRevoked(), handler.onRevoked(), handler.onRevoked()]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not loop: a second revocation soon after a refresh signs out, once', async () => {
    const { handler, refresh, signOut, tick } = setup('new');
    await handler.onRevoked();
    tick(1_000);
    await handler.onRevoked();
    await handler.onRevoked();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(handler.signingOut).toBe(true);
  });

  it('allows another refresh after the loop window', async () => {
    let n = 0;
    const { handler, refresh, signOut, tick } = setup(async () => `t${++n}`);
    await handler.onRevoked();
    tick(LOOP_WINDOW_MS + 1);
    await handler.onRevoked();
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe('watchForRevokedTokens', () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  it('reports only API 401s with code TOKEN_REVOKED and returns the response untouched', async () => {
    const onRevoked = vi.fn();
    const responses = [
      json(401, { code: 'TOKEN_REVOKED' }),
      json(401, { message: 'expired' }),
      json(401, { code: 'TOKEN_REVOKED' }),
      json(200, { code: 'TOKEN_REVOKED' }),
    ];
    const target = { fetch: vi.fn(async () => responses.shift()!) as unknown as typeof fetch };
    const restore = watchForRevokedTokens(target, 'http://api.test/', onRevoked);
    const first = await target.fetch('http://api.test/api/users/me');
    expect(await first.json()).toEqual({ code: 'TOKEN_REVOKED' });
    await target.fetch('http://api.test/api/notifications');
    await target.fetch('https://elsewhere.test/x');
    await target.fetch(new URL('http://api.test/api/ok'));
    await new Promise((r) => setTimeout(r, 0));
    expect(onRevoked).toHaveBeenCalledTimes(1);
    restore();
    expect(vi.isMockFunction(target.fetch)).toBe(true);
  });
});
