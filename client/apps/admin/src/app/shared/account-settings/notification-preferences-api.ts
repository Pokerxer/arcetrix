// app/shared/account-settings/notification-preferences-api.ts — the signed-in
// user's own notification switches (in-app, plus opt-in email for stock/expiry).
//
// Every call is "me": the server reads the user from the bearer token, so no
// user id or tenant id is ever sent from here (and must not be).
//
// Contract: "Contract: self-service account API" in
// docs/superpowers/specs/RESUME-core-user-account.md.
//   GET   /api/users/me           → notificationPreferences + notificationCategories
//   PATCH /api/users/preferences  { notifications: { <key>: { inApp } | { email } } }
//                                 → { notificationPreferences, notificationCategories, … }
// A category lists the channels it supports in `channels`: in-app everywhere,
// email only for stock + expiry (off unless switched on). SMS/WhatsApp do not
// exist and are refused with 400, so this module never sends them.
import { AccountApiError } from './account-api';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

/** Categories the server knows today (server/services/tenantNotificationRecipients.js CATEGORIES). */
export const NOTIFICATION_CATEGORY_KEYS = [
  'stock',
  'performance',
  'suggestions',
  'products',
  'expiry',
  // platform admins (super_admin/admin without a business)
  'approvals',
  'newTenants',
  'system',
] as const;

export type NotificationChannel = 'inApp' | 'email';

export interface NotificationCategory {
  key: string;
  label: string;
  /** Server-written explanation (may say which notices are always on). */
  description: string;
  channels: string[];
  /** A platform-admin category (approvals, new tenants, system). */
  platform: boolean;
  /** The user's role/permissions can receive this category. */
  available: boolean;
}

/** inApp: absent = on. email: opt-in, present only where the category offers it. */
export type NotificationPreferenceMap = Record<
  string,
  { inApp: boolean; email?: boolean }
>;

export interface NotificationSettings {
  preferences: NotificationPreferenceMap;
  categories: NotificationCategory[];
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Turn a `/me` or `/preferences` payload into the shape the page renders.
 * A missing or non-false preference means "on", matching the server.
 */
export function normalizeNotificationSettings(raw: unknown): NotificationSettings {
  if (!isRecord(raw) || !Array.isArray(raw.notificationCategories)) {
    throw new AccountApiError(
      'Your notification settings could not be read.',
      0
    );
  }
  const categories: NotificationCategory[] = [];
  const seen = new Set<string>();
  for (const item of raw.notificationCategories) {
    if (!isRecord(item) || typeof item.key !== 'string' || !item.key) continue;
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    categories.push({
      key: item.key,
      label:
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim()
          : item.key,
      description:
        typeof item.description === 'string' ? item.description.trim() : '',
      channels: Array.isArray(item.channels)
        ? item.channels.filter((c): c is string => typeof c === 'string')
        : [],
      platform: item.platform === true,
      available: item.available === true,
    });
  }
  const stored = isRecord(raw.notificationPreferences)
    ? raw.notificationPreferences
    : {};
  const preferences: NotificationPreferenceMap = {};
  for (const key of new Set<string>([...NOTIFICATION_CATEGORY_KEYS, ...seen])) {
    const entry = stored[key];
    const offersEmail = categories.some(
      (c) => c.key === key && c.channels.includes('email')
    );
    preferences[key] = {
      inApp: !(isRecord(entry) && entry.inApp === false),
      // Email is opt-in: only an explicit true counts.
      ...(offersEmail
        ? { email: isRecord(entry) && entry.email === true }
        : {}),
    };
  }
  return { preferences, categories };
}

/** Categories that get an email switch: available and offered by email. */
export function emailCategories(
  categories: NotificationCategory[]
): NotificationCategory[] {
  return categories.filter(
    (c) => c.available && c.channels.includes('email')
  );
}

/** Categories that get a switch: available to this user and offered in-app. */
export function switchableCategories(
  categories: NotificationCategory[]
): NotificationCategory[] {
  return categories.filter(
    (c) => c.available && c.channels.includes('inApp')
  );
}

async function request(
  token: string,
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {}
): Promise<unknown> {
  if (!token) {
    throw new AccountApiError(
      'Your session has expired. Please sign in again.',
      401
    );
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method || 'GET',
      signal: init.signal,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') throw error;
    throw new AccountApiError(
      'Unable to reach the server. Check your connection and try again.',
      0
    );
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || !isRecord(body) || body.success !== true) {
    const message =
      isRecord(body) && typeof body.message === 'string' && body.message
        ? body.message
        : response.status === 401
          ? 'Your session has expired. Please sign in again.'
          : response.status === 429
            ? 'Too many attempts. Please wait a few minutes and try again.'
            : 'Something went wrong. Please try again.';
    throw new AccountApiError(message, response.status);
  }
  return body.data;
}

export async function fetchNotificationPreferences(
  token: string,
  signal?: AbortSignal
): Promise<NotificationSettings> {
  return normalizeNotificationSettings(
    await request(token, '/api/users/me', { signal })
  );
}

/** Switch one category on one channel; answers with the saved state. */
export async function updateNotificationPreference(
  token: string,
  key: string,
  value: boolean,
  channel: NotificationChannel = 'inApp'
): Promise<NotificationSettings> {
  return normalizeNotificationSettings(
    await request(token, '/api/users/preferences', {
      method: 'PATCH',
      body: { notifications: { [key]: { [channel]: value } } },
    })
  );
}
