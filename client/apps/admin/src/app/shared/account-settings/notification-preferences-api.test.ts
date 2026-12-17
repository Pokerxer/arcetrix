import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountApiError } from './account-api';
import {
  fetchNotificationPreferences,
  emailCategories,
  normalizeNotificationSettings,
  switchableCategories,
  updateNotificationPreference,
} from './notification-preferences-api';

const categories = [
  { key: 'stock', label: 'Low stock alerts', channels: ['inApp'], available: true },
  { key: 'performance', label: 'Product performance', channels: ['inApp'], available: false },
  { key: 'suggestions', label: 'Product suggestions', channels: ['inApp'], available: false },
  { key: 'products', label: 'Catalogue approvals and rejections', channels: ['inApp'], available: true },
  { key: 'expiry', label: 'Batch expiry alerts', channels: ['inApp'], available: true },
];

const ok = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('normalizeNotificationSettings', () => {
  it('treats every missing or non-false preference as on', () => {
    const s = normalizeNotificationSettings({
      notificationPreferences: { expiry: { inApp: false }, stock: {}, products: { inApp: 'no' } },
      notificationCategories: categories,
    });
    expect(s.preferences).toEqual({
      stock: { inApp: true },
      performance: { inApp: true },
      suggestions: { inApp: true },
      products: { inApp: true },
      expiry: { inApp: false },
      approvals: { inApp: true },
      newTenants: { inApp: true },
      system: { inApp: true },
    });
    expect(s.categories).toHaveLength(5);
  });

  it('defaults to all on when preferences are absent', () => {
    const s = normalizeNotificationSettings({ notificationCategories: categories });
    expect(Object.values(s.preferences).every((p) => p.inApp)).toBe(true);
  });

  it('keeps only well-formed categories and requires `available: true`', () => {
    const s = normalizeNotificationSettings({
      notificationCategories: [
        ...categories,
        null,
        { label: 'no key' },
        { key: 'stock', label: 'duplicate', available: true, channels: ['inApp'] },
        { key: 'weird', available: 'yes', channels: ['inApp'] },
      ],
    });
    expect(s.categories.map((c) => c.key)).toEqual([
      'stock', 'performance', 'suggestions', 'products', 'expiry', 'weird',
    ]);
    expect(s.categories.find((c) => c.key === 'weird')).toMatchObject({
      label: 'weird',
      available: false,
    });
    expect(s.preferences.weird).toEqual({ inApp: true });
  });

  it('refuses a payload without categories', () => {
    expect(() => normalizeNotificationSettings({ notificationPreferences: {} })).toThrow(
      AccountApiError
    );
  });
});

describe('switchableCategories', () => {
  it('returns only available categories offered in-app', () => {
    const s = normalizeNotificationSettings({
      notificationCategories: [
        ...categories,
        { key: 'extra', label: 'Email only', channels: ['email'], available: true },
      ],
    });
    expect(switchableCategories(s.categories).map((c) => c.key)).toEqual([
      'stock', 'products', 'expiry',
    ]);
  });
});

describe('fetchNotificationPreferences', () => {
  it('reads GET /api/users/me with the bearer token only', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({ _id: 'u1', email: 'a@b.ng', notificationPreferences: {}, notificationCategories: categories })
    );
    vi.stubGlobal('fetch', fetchMock);
    const s = await fetchNotificationPreferences('tok');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/users\/me$/);
    expect(init.method).toBe('GET');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(init.body).toBeUndefined();
    expect(s.preferences.stock).toEqual({ inApp: true });
  });

  it('refuses to call without a token', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchNotificationPreferences('')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('turns a network failure into a readable error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchNotificationPreferences('tok')).rejects.toMatchObject({
      status: 0,
      message: expect.stringMatching(/Unable to reach the server/),
    });
  });
});

describe('updateNotificationPreference', () => {
  it('PATCHes one in-app value and returns the saved state', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({
        notificationPreferences: { stock: { inApp: false } },
        notificationCategories: categories,
        language: 'en',
        preferredCurrency: 'NGN',
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const s = await updateNotificationPreference('tok', 'stock', false);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/users\/preferences$/);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ notifications: { stock: { inApp: false } } });
    // No user or tenant id ever leaves the client.
    expect(init.body).not.toMatch(/user|tenant|_id/i);
    expect(s.preferences.stock).toEqual({ inApp: false });
    expect(s.preferences.expiry).toEqual({ inApp: true });
  });

  it('surfaces the server message on a 400', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ success: false, message: 'Unknown notification category: x' }),
          { status: 400 }
        )
      )
    );
    await expect(updateNotificationPreference('tok', 'x', false)).rejects.toMatchObject({
      status: 400,
      message: 'Unknown notification category: x',
    });
  });
});

describe('email channel', () => {
  it('is opt-in, only where a category offers it, and PATCHes the email channel', async () => {
    const cats = [
      { key: 'stock', label: 'Low stock alerts', channels: ['inApp', 'email'], available: true },
      { key: 'expiry', label: 'Batch expiry alerts', channels: ['inApp', 'email'], available: false },
      { key: 'products', label: 'Approvals', channels: ['inApp'], available: true },
    ];
    const s = normalizeNotificationSettings({
      notificationPreferences: { stock: { email: 'yes' }, expiry: { email: true } },
      notificationCategories: cats,
    });
    expect(s.preferences.stock).toEqual({ inApp: true, email: false });
    expect(s.preferences.expiry).toEqual({ inApp: true, email: true });
    expect(s.preferences.products).toEqual({ inApp: true });
    expect(emailCategories(s.categories).map((c) => c.key)).toEqual(['stock']);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { notificationCategories: cats, notificationPreferences: { stock: { email: true } } } }), { status: 200 })
    );
    vi.stubGlobal('fetch', fetchMock);
    const saved = await updateNotificationPreference('tok', 'stock', true, 'email');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ notifications: { stock: { email: true } } });
    expect(saved.preferences.stock.email).toBe(true);
  });
});
