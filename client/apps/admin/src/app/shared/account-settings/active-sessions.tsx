'use client';
// Password & security → "Where you're signed in": every device holding a live
// refresh token for this account, with sign-out per device and "sign out all
// other sessions". Both ask for confirmation first.
//
// What each action does (server: accountSecurity.service.js):
//  - Sign out one device: its refresh token is revoked, so it cannot renew.
//    The access token it already holds keeps working until it expires.
//  - Sign out all other sessions: every other refresh token is revoked AND all
//    access tokens are retired at once. This device refreshes and stays in.
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Text, Title } from 'rizzui';
import { PiDesktop, PiDeviceMobile } from 'react-icons/pi';
import {
  fetchMySessions,
  revokeMyOtherSessions,
  revokeMySession,
  type AccountSession,
  type SessionList,
} from './account-security-api';
import { formatAccountDateTime } from './account-format';

type Confirm = { kind: 'one'; session: AccountSession } | { kind: 'others' };

const isMobile = (device: string) => /iOS|Android|Mobile app/.test(device);
const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export default function ActiveSessions({
  token,
  onTokensRotated,
}: {
  token: string;
  /** Called after "sign out others": this device needs a fresh access token. */
  onTokensRotated?: () => Promise<void> | void;
}) {
  const [data, setData] = useState<SessionList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    fetchMySessions(token, controller.signal)
      .then((next) => !controller.signal.aborted && setData(next))
      .catch((err) => {
        if (!controller.signal.aborted)
          setLoadError(errorText(err, 'Your sessions could not be loaded.'));
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [token, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  async function confirmAction() {
    if (!confirm) return;
    setBusy(true);
    setActionError('');
    try {
      if (confirm.kind === 'one') {
        await revokeMySession(token, confirm.session.id);
        setData((d) =>
          d
            ? {
                ...d,
                sessions: d.sessions.filter((s) => s.id !== confirm.session.id),
              }
            : d
        );
        setNotice(`${confirm.session.device} was signed out.`);
      } else {
        const result = await revokeMyOtherSessions(token);
        setNotice(
          result.keptCurrent
            ? `Signed out ${result.revokedCount} other session${result.revokedCount === 1 ? '' : 's'}.`
            : 'Signed out every session. You may be asked to sign in again on this device.'
        );
        await onTokensRotated?.();
        reload();
      }
      setConfirm(null);
    } catch (err) {
      setActionError(errorText(err, 'That session could not be signed out.'));
    } finally {
      setBusy(false);
    }
  }

  const sessions = data?.sessions ?? [];
  const others = sessions.filter((s) => !s.current);

  return (
    <section aria-labelledby="sessions-title" className="mt-10">
      <div className="flex flex-col gap-3 border-b border-dashed border-muted pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Title
            as="h2"
            id="sessions-title"
            className="text-lg font-semibold text-gray-900"
          >
            Where you’re signed in
          </Title>
          <Text className="mt-1 text-sm text-gray-500">
            Devices that can still use your account. Sign out any you don’t
            recognise, then change your password.
          </Text>
        </div>
        {sessions.length > 1 && (
          <Button
            variant="outline"
            className="self-start"
            disabled={busy}
            onClick={() => {
              setNotice('');
              setActionError('');
              setConfirm({ kind: 'others' });
            }}
          >
            Sign out other sessions
          </Button>
        )}
      </div>

      {notice && (
        <Text role="status" className="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-800">
          {notice}
        </Text>
      )}

      {confirm && (
        <div
          role="alertdialog"
          aria-labelledby="session-confirm-title"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4"
        >
          <Text id="session-confirm-title" className="text-sm font-medium text-amber-900">
            {confirm.kind === 'one'
              ? `Sign out ${confirm.session.device}${confirm.session.current ? ' (this device)' : ''}?`
              : data?.currentIdentified
                ? `Sign out ${others.length} other session${others.length === 1 ? '' : 's'}? You stay signed in here.`
                : 'Sign out every other session? This device can’t be told apart from the others, so you may need to sign in again here too.'}
          </Text>
          <Text className="mt-1 text-xs text-amber-800">
            {confirm.kind === 'one'
              ? 'It can no longer renew its sign-in. Anything it already loaded keeps working until its current sign-in expires.'
              : 'Those devices are signed out right away.'}
          </Text>
          {actionError && (
            <Text role="alert" className="mt-2 text-sm text-red-700">
              {actionError}
            </Text>
          )}
          <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button size="sm" color="danger" isLoading={busy} onClick={confirmAction}>
              Sign out
            </Button>
          </div>
        </div>
      )}

      <div className="py-4">
        {loading && !data && (
          <div role="status" aria-live="polite" className="space-y-3">
            <span className="sr-only">Loading your sessions…</span>
            {[0, 1].map((i) => (
              <div key={i} aria-hidden className="h-16 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
        )}

        {loadError && !data && (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <Text className="text-sm text-red-700">{loadError}</Text>
            <Button size="sm" variant="outline" onClick={reload}>
              Retry
            </Button>
          </div>
        )}

        {data && sessions.length === 0 && (
          <Text className="rounded-lg border border-dashed border-muted p-4 text-sm text-gray-500">
            No active sessions were found. Sessions from before this list
            existed appear after their next sign-in or refresh.
          </Text>
        )}

        {sessions.length > 0 && (
          <ul className="divide-y divide-muted rounded-lg border border-muted" aria-label="Signed-in devices">
            {sessions.map((s) => {
              const Icon = isMobile(s.device) ? PiDeviceMobile : PiDesktop;
              return (
                <li key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-gray-500" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-gray-900">
                        <span className="break-words">{s.device}</span>
                        {s.current && (
                          <Badge variant="flat" color="success" size="sm">
                            This device
                          </Badge>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {s.ipAddress ? `IP ${s.ipAddress} · ` : ''}
                        Last active {formatAccountDateTime(s.lastUsedAt)}
                      </p>
                      <p className="text-xs text-gray-400">
                        Signed in {formatAccountDateTime(s.signedInAt)}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="text"
                    className="self-start text-red-600 sm:self-center"
                    disabled={busy}
                    aria-label={`Sign out ${s.device}${s.current ? ' (this device)' : ''}`}
                    onClick={() => {
                      setNotice('');
                      setActionError('');
                      setConfirm({ kind: 'one', session: s });
                    }}
                  >
                    Sign out
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {data && !data.currentIdentified && sessions.length > 0 && (
          <Text className="mt-2 text-xs text-gray-500">
            This device isn’t marked because you signed in before device
            tracking started. It will be marked after your next sign-in.
          </Text>
        )}
      </div>
    </section>
  );
}
