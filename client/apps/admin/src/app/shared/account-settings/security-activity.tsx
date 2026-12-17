'use client';
// Password & security → "Recent security activity": the user's own sign-ins,
// failed attempts, password / two-factor changes, backup-code regeneration
// and session sign-outs (server: AuditLog, newest first, at most 30).
import { useEffect, useState } from 'react';
import { Button, Text, Title } from 'rizzui';
import { PiCheckCircle, PiWarningCircle } from 'react-icons/pi';
import {
  fetchMySecurityActivity,
  type SecurityEvent,
} from './account-security-api';
import { formatAccountDateTime } from './account-format';

export default function SecurityActivity({
  token,
  refreshKey = 0,
}: {
  token: string;
  /** Bump to re-read after an action on this page. */
  refreshKey?: number;
}) {
  const [events, setEvents] = useState<SecurityEvent[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchMySecurityActivity(token, controller.signal)
      .then((next) => !controller.signal.aborted && setEvents(next))
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'Your security activity could not be loaded.'
          );
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, [token, attempt, refreshKey]);

  return (
    <section aria-labelledby="activity-title" className="mt-10">
      <div className="border-b border-dashed border-muted pb-6">
        <Title as="h2" id="activity-title" className="text-lg font-semibold text-gray-900">
          Recent security activity
        </Title>
        <Text className="mt-1 text-sm text-gray-500">
          Sign-ins, failed attempts and changes to your password, two-factor
          and sessions. If something here wasn’t you, change your password.
        </Text>
      </div>
      <div className="py-4">
        {loading && !events && (
          <div role="status" aria-live="polite" className="space-y-2">
            <span className="sr-only">Loading security activity…</span>
            {[0, 1, 2].map((i) => (
              <div key={i} aria-hidden className="h-10 animate-pulse rounded bg-gray-100" />
            ))}
          </div>
        )}
        {error && !events && (
          <div
            role="alert"
            className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <Text className="text-sm text-red-700">{error}</Text>
            <Button size="sm" variant="outline" onClick={() => setAttempt((n) => n + 1)}>
              Retry
            </Button>
          </div>
        )}
        {events && events.length === 0 && (
          <Text className="rounded-lg border border-dashed border-muted p-4 text-sm text-gray-500">
            No security activity recorded yet. Sign-ins and changes appear here
            from now on.
          </Text>
        )}
        {events && events.length > 0 && (
          <ol className="divide-y divide-muted rounded-lg border border-muted" aria-label="Security events">
            {events.map((e) => {
              const failed = e.result !== 'success';
              const Icon = failed ? PiWarningCircle : PiCheckCircle;
              return (
                <li key={e.id} className="flex items-start gap-3 p-3">
                  <Icon
                    aria-hidden
                    className={`mt-0.5 h-5 w-5 shrink-0 ${failed ? 'text-amber-600' : 'text-green-600'}`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm text-gray-900">
                      {e.label}
                      {failed && <span className="sr-only"> (failed)</span>}
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatAccountDateTime(e.at)}
                      {e.device ? ` · ${e.device}` : ''}
                      {e.ipAddress ? ` · IP ${e.ipAddress}` : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
