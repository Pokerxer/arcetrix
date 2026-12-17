'use client';
// app/shared/account-settings/notification-settings.tsx — account Notifications page
//
// One in-app switch per notification category the signed-in user can receive,
// plus opt-in email switches where the server offers them (stock + expiry: one
// digest email per scheduled check, verified addresses only). Platform admins
// get approvals / new tenants / system switches; urgent notices stay on.
// The server (User.notificationPreferences) is the source of truth: categories,
// channels and `available` come from GET /api/users/me, and each toggle is
// PATCH /api/users/preferences. SMS does not exist and is said so plainly.
// Contract: docs/superpowers/specs/RESUME-core-user-account.md.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import HorizontalFormBlockWrapper from '@/app/shared/account-settings/horiozontal-block';
import { useNotifications } from '@/app/shared/notifications/use-notifications';
import cn from '@core/utils/class-names';
import {
  fetchNotificationPreferences,
  emailCategories,
  switchableCategories,
  updateNotificationPreference,
  type NotificationCategory,
  type NotificationChannel,
  type NotificationPreferenceMap,
} from './notification-preferences-api';

// Short explanations, keyed by server category (tenantNotificationRecipients.js).
const CATEGORY_DETAILS: Record<string, string> = {
  stock: 'When a product falls below the minimum level you saved.',
  expiry: 'Batches that are expired, expiring soon or quarantined.',
  products: 'When a product you submitted is approved or rejected.',
  performance: 'How your products are selling.',
  suggestions: 'Ideas for what to stock or promote next.',
};
const EMAIL_DETAILS: Record<string, string> = {
  stock: 'New low-stock alerts, gathered into one email per check.',
  expiry: 'New expiry alerts, gathered into one email per check.',
};

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

function useSessionToken() {
  const { data: session, status } = useSession();
  const token =
    status === 'authenticated'
      ? ((session?.user as { token?: string } | undefined)?.token ?? '')
      : '';
  return { token, status };
}

/** Loads the switches and saves one category at a time, optimistically. */
function useNotificationPreferences() {
  const { token, status } = useSessionToken();
  const [categories, setCategories] = useState<NotificationCategory[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreferenceMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (status === 'loading') return;
    if (!token) {
      setLoading(false);
      setError('Your session has expired. Please sign in again.');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchNotificationPreferences(token, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setCategories(next.categories);
        setPreferences(next.preferences);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorText(err, 'Your notification settings could not be loaded.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, status, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // Pending/error state is keyed per switch: "<category>:<channel>".
  const toggle = useCallback(
    async (key: string, channel: NotificationChannel = 'inApp') => {
      const id = `${key}:${channel}`;
      if (pending[id]) return;
      const current = preferences[key] || { inApp: true };
      const previous =
        channel === 'inApp' ? current.inApp !== false : current.email === true;
      const next = !previous;
      setPreferences((p) => ({
        ...p,
        [key]: { ...(p[key] || { inApp: true }), [channel]: next },
      }));
      setPending((p) => ({ ...p, [id]: true }));
      setRowErrors((e) => ({ ...e, [id]: '' }));
      try {
        const saved = await updateNotificationPreference(
          token,
          key,
          next,
          channel
        );
        // Take only this switch from the answer, so another switch still in
        // flight keeps its own optimistic value.
        const savedEntry = saved.preferences[key];
        setPreferences((p) => ({
          ...p,
          [key]: {
            ...(p[key] || { inApp: true }),
            [channel]:
              channel === 'inApp'
                ? savedEntry?.inApp !== false
                : savedEntry?.email === true,
          },
        }));
        setCategories(saved.categories);
      } catch (err) {
        setPreferences((p) => ({
          ...p,
          [key]: { ...(p[key] || { inApp: true }), [channel]: previous },
        }));
        setRowErrors((e) => ({
          ...e,
          [id]: errorText(err, 'This change could not be saved.'),
        }));
      } finally {
        setPending((p) => ({ ...p, [id]: false }));
      }
    },
    [pending, preferences, token]
  );

  return {
    categories,
    preferences,
    loading,
    error,
    retry,
    pending,
    rowErrors,
    toggle,
  };
}

function InboxStatus() {
  const inbox = useNotifications({ limit: 1 });
  if (inbox.error)
    return (
      <p role="alert" className="text-sm text-red-700">
        {inbox.error}{' '}
        {!inbox.error.startsWith('Sign in') && (
          <button
            type="button"
            onClick={() => void inbox.refresh()}
            className="font-semibold underline"
          >
            Retry
          </button>
        )}
      </p>
    );
  if (inbox.loading && !inbox.data.total)
    return (
      <p role="status" className="text-sm text-gray-500">
        Checking your inbox…
      </p>
    );
  const unread = inbox.data.unreadCount;
  return (
    <p role="status" className="text-sm text-gray-700">
      {unread
        ? `You have ${unread} unread notification${unread === 1 ? '' : 's'}.`
        : 'You have no unread notifications.'}
    </p>
  );
}

function PreferenceSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading your notification settings…</span>
      <ul
        aria-hidden
        className="animate-pulse divide-y divide-muted rounded-lg border border-muted"
      >
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex items-center gap-4 px-4 py-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 max-w-full rounded bg-gray-200" />
              <div className="h-3 w-64 max-w-full rounded bg-gray-100" />
            </div>
            <div className="h-6 w-11 shrink-0 rounded-full bg-gray-200" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PreferenceSwitch({
  category,
  channel = 'inApp',
  checked,
  pending,
  error,
  blockedReason,
  onToggle,
}: {
  category: NotificationCategory;
  channel?: NotificationChannel;
  checked: boolean;
  pending: boolean;
  error: string;
  /** Shown, and the switch is locked, when this switch cannot change now. */
  blockedReason?: string;
  onToggle: () => void;
}) {
  const base = `notif-pref-${category.key}-${channel}`;
  const labelId = `${base}-label`;
  const detailId = `${base}-detail`;
  const errorId = `${base}-error`;
  const detail =
    channel === 'email'
      ? [EMAIL_DETAILS[category.key], blockedReason].filter(Boolean).join(' ')
      : category.description || CATEGORY_DETAILS[category.key];
  const locked = pending || !!blockedReason;
  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p id={labelId} className="text-sm font-medium text-gray-900">
            {category.label}
          </p>
          {detail && (
            <p id={detailId} className="text-sm text-gray-500">
              {detail}
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={labelId}
          aria-describedby={
            [detail ? detailId : '', error ? errorId : '']
              .filter(Boolean)
              .join(' ') || undefined
          }
          aria-busy={pending || undefined}
          // aria-disabled (not disabled) keeps keyboard focus on the switch
          // while it saves; the hook ignores clicks until the save settles.
          aria-disabled={locked || undefined}
          onClick={() => {
            if (!blockedReason) onToggle();
          }}
          className={cn(
            // 44px tall hit area around a 24px track for touch.
            'relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
            pending && 'cursor-wait opacity-60',
            blockedReason && 'cursor-not-allowed opacity-50'
          )}
        >
          <span
            aria-hidden
            className={cn(
              'relative h-6 w-11 rounded-full transition-colors',
              checked ? 'bg-primary' : 'bg-gray-300'
            )}
          >
            <span
              className={cn(
                'absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
                checked ? 'translate-x-5' : 'translate-x-0'
              )}
            />
          </span>
        </button>
      </div>
      {pending && (
        <p role="status" className="mt-1 text-xs text-gray-500">
          Saving…
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">
          {error} Your previous setting was kept.
        </p>
      )}
    </li>
  );
}

type Prefs = ReturnType<typeof useNotificationPreferences>;

function PreferenceList({
  platform,
  prefs,
}: {
  platform: boolean;
  prefs: Prefs;
}) {
  if (prefs.loading) return <PreferenceSkeleton />;
  if (prefs.error)
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <p className="text-sm text-red-700">{prefs.error}</p>
        <button
          type="button"
          onClick={prefs.retry}
          className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Retry
        </button>
      </div>
    );
  const switchable = switchableCategories(prefs.categories);
  if (!switchable.length)
    return (
      <p className="rounded-lg border border-muted bg-gray-50 p-4 text-sm text-gray-700">
        {platform
          ? 'No platform notices can be switched off for your account.'
          : 'Your role doesn’t receive any notifications that can be switched off here.'}
      </p>
    );
  return (
    <ul
      aria-label="In-app notification types"
      className="divide-y divide-muted rounded-lg border border-muted"
    >
      {switchable.map((category) => (
        <PreferenceSwitch
          key={category.key}
          category={category}
          checked={prefs.preferences[category.key]?.inApp !== false}
          pending={!!prefs.pending[`${category.key}:inApp`]}
          error={prefs.rowErrors[`${category.key}:inApp`] || ''}
          onToggle={() => void prefs.toggle(category.key, 'inApp')}
        />
      ))}
    </ul>
  );
}

function EmailPreferenceList({ prefs }: { prefs: Prefs }) {
  if (prefs.loading || prefs.error) return null;
  const list = emailCategories(prefs.categories);
  if (!list.length)
    return (
      <p className="rounded-lg border border-muted bg-gray-50 p-4 text-sm text-gray-700">
        None of the notifications you receive can be sent by email yet.
        Account emails such as password resets are always sent.
      </p>
    );
  return (
    <ul
      aria-label="Email notification types"
      className="divide-y divide-muted rounded-lg border border-muted"
    >
      {list.map((category) => {
        const inAppOff = prefs.preferences[category.key]?.inApp === false;
        return (
          <PreferenceSwitch
            key={category.key}
            category={category}
            channel="email"
            checked={!inAppOff && prefs.preferences[category.key]?.email === true}
            pending={!!prefs.pending[`${category.key}:email`]}
            error={prefs.rowErrors[`${category.key}:email`] || ''}
            blockedReason={
              inAppOff
                ? 'Turn the in-app switch back on first: emails are sent for new alerts in your inbox.'
                : undefined
            }
            onToggle={() => void prefs.toggle(category.key, 'email')}
          />
        );
      })}
    </ul>
  );
}

export default function NotificationSettingsView() {
  const { data: session } = useSession();
  const user = session?.user as
    | { role?: string; tenantId?: string | null }
    | undefined;
  // Platform admins, with or without a business (owner option a, 2026-12-15).
  const platform = ['super_admin', 'admin'].includes(user?.role || '');
  const withBusiness = platform && !!user?.tenantId;
  const prefs = useNotificationPreferences();
  return (
    <div className="@container">
      <HorizontalFormBlockWrapper
        title="In-app notifications"
        description="Shown under the bell in the header and on your notifications page. Turn off the kinds you don't want; changes save straight away."
        descriptionClassName="max-w-[344px]"
      >
        <div className="col-span-2 min-w-0 space-y-4">
          <InboxStatus />
          <PreferenceList platform={platform} prefs={prefs} />
          <p className="text-sm text-gray-500">
            {withBusiness
              ? 'You see platform notices addressed to you and every notice for your own business. Urgent security and critical notices always arrive, whatever these switches say.'
              : platform
                ? 'You see platform notices addressed to you. Urgent security and critical notices always arrive, whatever these switches say.'
                : 'You only see notices for your own business, and only the kinds your role is allowed to act on.'}
          </p>
          <Link
            href="/notifications"
            className="inline-block rounded text-sm font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Open notifications
          </Link>
        </div>
      </HorizontalFormBlockWrapper>
      <HorizontalFormBlockWrapper
        title="Email"
        description="Off unless you turn it on. At most one email per check, listing only alerts that are new since the last one, and only to a verified email address. Text messages aren't available."
        descriptionClassName="max-w-[344px]"
        className="border-0 pb-0"
      >
        <div className="col-span-2 min-w-0 space-y-4">
          <EmailPreferenceList prefs={prefs} />
        </div>
      </HorizontalFormBlockWrapper>
    </div>
  );
}
