import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchMySecurityActivity,
  fetchMySessions,
  normalizeSessions,
  regenerateBackupCodes,
  revokeMyOtherSessions,
  revokeMySession,
} from './account-security-api';
import { AccountApiError } from './account-api';

const ok = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200 });
const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ success: false, message }), { status });

afterEach(() => vi.unstubAllGlobals());

describe('account security api', () => {
  it('lists sessions with the bearer token only and keeps the server\'s masked IP', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({
        sessions: [
          { id: 'a'.repeat(24), device: 'Chrome on macOS', ipAddress: '1.2.3.x', signedInAt: '2026-12-01T10:00:00Z', lastUsedAt: '2026-12-15T10:00:00Z', current: true },
          { id: '', device: 'junk' },
        ],
        currentIdentified: true,
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const list = await fetchMySessions('tok');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/users\/me\/sessions$/);
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(list.sessions).toHaveLength(1);
    expect(list.sessions[0]).toMatchObject({ ipAddress: '1.2.3.x', current: true });
    expect(list.currentIdentified).toBe(true);
    expect(() => normalizeSessions({})).toThrow(AccountApiError);
  });

  it('revokes one session by id with DELETE and refuses a non-id before calling', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ revoked: true, current: false }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(revokeMySession('tok', '../users/x')).rejects.toBeInstanceOf(AccountApiError);
    expect(fetchMock).not.toHaveBeenCalled();
    await revokeMySession('tok', 'b'.repeat(24));
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/users\/me\/sessions\/b{24}$/);
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('a 404 from another user\'s session surfaces as an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fail(404, 'Session not found')));
    await expect(revokeMySession('tok', 'c'.repeat(24))).rejects.toMatchObject({ status: 404, message: 'Session not found' });
  });

  it('signs out other sessions and regenerates backup codes with the password', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(ok({ revokedCount: 2, keptCurrent: true }))
      .mockResolvedValueOnce(ok({ backupCodes: ['AAAA1111', 'BBBB2222'], remaining: 2 }))
      .mockResolvedValueOnce(ok({ backupCodes: [] }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await revokeMyOtherSessions('tok')).toEqual({ revokedCount: 2, keptCurrent: true });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/sessions\/revoke-others$/);
    expect(await regenerateBackupCodes('tok', 'Pw!12345')).toEqual(['AAAA1111', 'BBBB2222']);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ currentPassword: 'Pw!12345' });
    await expect(regenerateBackupCodes('tok', 'Pw!12345')).rejects.toBeInstanceOf(AccountApiError);
  });

  it('reads security activity and normalises results', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok({ events: [
      { id: 'e1', action: 'ACCOUNT_SIGN_IN_FAILED', label: 'Failed sign-in', result: 'failure', at: '2026-12-15T09:00:00Z', ipAddress: '1.2.3.x' },
      { id: 'e2', action: 'X', result: 'weird' },
    ] })));
    const events = await fetchMySecurityActivity('tok');
    expect(events.map((e) => e.result)).toEqual(['failure', 'success']);
    expect(events[1].label).toBe('X');
  });
});
