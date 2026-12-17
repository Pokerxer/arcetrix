// app/shared/account-settings/account-security-api.ts — own sessions, backup
// codes and security activity for /profile/security.
//
// Every call is "me" (bearer token only, never a user or tenant id). Contract
// in docs/superpowers/specs/RESUME-core-user-account.md:
//   GET    /api/users/me/sessions                 → { sessions[], currentIdentified }
//   DELETE /api/users/me/sessions/:id             → { revoked, current }   (404 if not yours)
//   POST   /api/users/me/sessions/revoke-others   → { revokedCount, keptCurrent }
//   POST   /api/users/mfa/backup-codes            { currentPassword } → { backupCodes, remaining }
//   GET    /api/users/me/security-activity        → { events[] }
import { AccountApiError, request } from './account-api';

export interface AccountSession {
  id: string;
  /** "Chrome on macOS" — a best guess from the browser's user agent. */
  device: string;
  /** Masked by the server ("102.89.4.x"); null when unknown. */
  ipAddress: string | null;
  signedInAt: string | null;
  lastUsedAt: string | null;
  /** True only when the server could prove this is the session making the call. */
  current: boolean;
}

export interface SessionList {
  sessions: AccountSession[];
  /** False for sign-ins from before session ids existed: no row is marked current. */
  currentIdentified: boolean;
}

export interface SecurityEvent {
  id: string;
  action: string;
  label: string;
  result: 'success' | 'failure' | 'denied';
  at: string | null;
  device: string | null;
  ipAddress: string | null;
}

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null);
const date = (v: unknown) =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null;

export function normalizeSessions(raw: unknown): SessionList {
  if (!isRecord(raw) || !Array.isArray(raw.sessions)) {
    throw new AccountApiError('Your sessions could not be read.', 0);
  }
  const sessions = raw.sessions.filter(isRecord).flatMap((row) =>
    str(row.id)
      ? [
          {
            id: str(row.id),
            device: str(row.device) || 'Unknown device',
            ipAddress: strOrNull(row.ipAddress),
            signedInAt: date(row.signedInAt),
            lastUsedAt: date(row.lastUsedAt) || date(row.signedInAt),
            current: row.current === true,
          },
        ]
      : []
  );
  return { sessions, currentIdentified: sessions.some((s) => s.current) };
}

export function normalizeEvents(raw: unknown): SecurityEvent[] {
  if (!isRecord(raw) || !Array.isArray(raw.events)) {
    throw new AccountApiError('Your security activity could not be read.', 0);
  }
  return raw.events.filter(isRecord).flatMap((row) =>
    str(row.id)
      ? [
          {
            id: str(row.id),
            action: str(row.action),
            label: str(row.label) || str(row.action),
            result:
              row.result === 'failure' || row.result === 'denied'
                ? row.result
                : 'success',
            at: date(row.at),
            device: strOrNull(row.device),
            ipAddress: strOrNull(row.ipAddress),
          },
        ]
      : []
  );
}

export async function fetchMySessions(
  token: string,
  signal?: AbortSignal
): Promise<SessionList> {
  return normalizeSessions(
    await request(token, '/api/users/me/sessions', { signal })
  );
}

export async function revokeMySession(token: string, id: string) {
  if (!/^[a-f\d]{24}$/i.test(id)) {
    throw new AccountApiError('That session could not be found.', 404);
  }
  const data = await request<Json>(
    token,
    `/api/users/me/sessions/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
  return { current: isRecord(data) && data.current === true };
}

export async function revokeMyOtherSessions(token: string) {
  const data = await request<Json>(
    token,
    '/api/users/me/sessions/revoke-others',
    { method: 'POST' }
  );
  return {
    revokedCount:
      isRecord(data) && typeof data.revokedCount === 'number'
        ? data.revokedCount
        : 0,
    keptCurrent: isRecord(data) && data.keptCurrent === true,
  };
}

/** Old codes stop working; the new ones are returned once. */
export async function regenerateBackupCodes(
  token: string,
  currentPassword: string
): Promise<string[]> {
  const data = await request<Json>(token, '/api/users/mfa/backup-codes', {
    method: 'POST',
    body: { currentPassword },
  });
  const codes =
    isRecord(data) && Array.isArray(data.backupCodes)
      ? data.backupCodes.filter((c): c is string => typeof c === 'string')
      : [];
  if (!codes.length) {
    throw new AccountApiError('New backup codes were not returned.', 0);
  }
  return codes;
}

export async function fetchMySecurityActivity(
  token: string,
  signal?: AbortSignal
): Promise<SecurityEvent[]> {
  return normalizeEvents(
    await request(token, '/api/users/me/security-activity?limit=30', { signal })
  );
}
