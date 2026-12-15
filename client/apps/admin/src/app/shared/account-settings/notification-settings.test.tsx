// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NotificationSettingsView from './notification-settings';

let user: { role: string; tenantId: string | null; token?: string } = {
  role: 'tenant_owner',
  tenantId: 't1',
  token: 'tok',
};
let inbox: Record<string, unknown>;
const refresh = vi.fn();
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user } }),
}));
vi.mock('@/app/shared/notifications/use-notifications', () => ({
  useNotifications: () => inbox,
}));

const categories = [
  { key: 'stock', label: 'Low stock alerts', channels: ['inApp'], available: true },
  { key: 'performance', label: 'Product performance', channels: ['inApp'], available: false },
  { key: 'suggestions', label: 'Product suggestions', channels: ['inApp'], available: false },
  { key: 'products', label: 'Catalogue approvals and rejections', channels: ['inApp'], available: true },
  { key: 'expiry', label: 'Batch expiry alerts', channels: ['inApp'], available: true },
];
const me = (prefs: Record<string, unknown> = {}, cats = categories) => ({
  _id: 'u1',
  email: 'ada@wyncity.ng',
  notificationPreferences: prefs,
  notificationCategories: cats,
});
const ok = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200 });
const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ success: false, message }), { status });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  user = { role: 'tenant_owner', tenantId: 't1', token: 'tok' };
  inbox = {
    data: { notifications: [], total: 4, unreadCount: 2, page: 1, limit: 1 },
    loading: false,
    error: '',
    refresh,
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const switchNamed = (name: RegExp | string) =>
  screen.findByRole('switch', { name });

it('shows one switch per available category, reflecting saved values', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok(me({ expiry: { inApp: false } }))));
  render(<NotificationSettingsView />);
  expect(await switchNamed('Low stock alerts')).toBeTruthy();
  const switches = screen.getAllByRole('switch');
  expect(switches).toHaveLength(3);
  expect(screen.queryByRole('switch', { name: 'Product performance' })).toBeNull();
  expect(screen.queryByRole('switch', { name: 'Product suggestions' })).toBeNull();
  expect((await switchNamed('Low stock alerts')).getAttribute('aria-checked')).toBe('true');
  expect((await switchNamed('Batch expiry alerts')).getAttribute('aria-checked')).toBe('false');
  // Each switch is described by a short explanation.
  const stock = await switchNamed('Low stock alerts');
  const describedBy = stock.getAttribute('aria-describedby') || '';
  expect(document.getElementById(describedBy.split(' ')[0])?.textContent).toMatch(
    /minimum level/
  );
  // No category offers email here, so the email section says so plainly.
  expect(screen.getByText(/can be sent by email yet/)).toBeTruthy();
});

it('toggles optimistically and keeps the server answer', async () => {
  const save = deferred<Response>();
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(ok(me()))
    .mockReturnValueOnce(save.promise);
  vi.stubGlobal('fetch', fetchMock);
  render(<NotificationSettingsView />);
  const stock = await switchNamed('Low stock alerts');
  fireEvent.click(stock);
  // Flipped before the server answers, and marked busy.
  expect(stock.getAttribute('aria-checked')).toBe('false');
  expect(stock.getAttribute('aria-busy')).toBe('true');
  expect(screen.getByText('Saving…')).toBeTruthy();
  // A second click while saving is ignored.
  fireEvent.click(stock);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const [url, init] = fetchMock.mock.calls[1];
  expect(String(url)).toMatch(/\/api\/users\/preferences$/);
  expect(init.method).toBe('PATCH');
  expect(JSON.parse(init.body)).toEqual({ notifications: { stock: { inApp: false } } });
  await act(async () => {
    save.resolve(
      ok({
        notificationPreferences: { stock: { inApp: false } },
        notificationCategories: categories,
        language: 'en',
        preferredCurrency: 'NGN',
      })
    );
  });
  await waitFor(() => expect(stock.getAttribute('aria-busy')).toBeNull());
  expect(stock.getAttribute('aria-checked')).toBe('false');
  expect(screen.queryByText('Saving…')).toBeNull();
});

it('rolls back and shows an inline error when saving fails', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(ok(me()))
      .mockResolvedValueOnce(fail(400, 'Channel email is not available'))
  );
  render(<NotificationSettingsView />);
  const products = await switchNamed('Catalogue approvals and rejections');
  fireEvent.click(products);
  expect(products.getAttribute('aria-checked')).toBe('false');
  await waitFor(() => expect(products.getAttribute('aria-checked')).toBe('true'));
  const alert = await screen.findByText(/Channel email is not available/);
  expect(alert.textContent).toMatch(/previous setting was kept/);
  expect(products.getAttribute('aria-describedby')).toContain(alert.id);
  // Other switches are untouched.
  expect((await switchNamed('Low stock alerts')).getAttribute('aria-checked')).toBe('true');
});

it('shows a loading skeleton, then an error with Retry that reloads', async () => {
  const first = deferred<Response>();
  const fetchMock = vi
    .fn()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(ok(me()));
  vi.stubGlobal('fetch', fetchMock);
  render(<NotificationSettingsView />);
  expect(screen.getByText('Loading your notification settings…')).toBeTruthy();
  expect(screen.queryAllByRole('switch')).toHaveLength(0);
  await act(async () => {
    first.resolve(fail(500, 'Server unavailable'));
  });
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Server unavailable');
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
  expect(await switchNamed('Low stock alerts')).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it('shows an empty state when no category is available for the role', async () => {
  user = { role: 'super_admin', tenantId: null, token: 'tok' };
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      ok(me({}, categories.map((c) => ({ ...c, available: false }))))
    )
  );
  render(<NotificationSettingsView />);
  expect(await screen.findByText(/No platform notices can be switched off/)).toBeTruthy();
  expect(screen.queryAllByRole('switch')).toHaveLength(0);
});

it('explains a missing session instead of calling the API', async () => {
  user = { role: 'tenant_owner', tenantId: 't1' };
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  render(<NotificationSettingsView />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/session has expired/);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('keeps the real unread count and the inbox link', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => ok(me())));
  render(<NotificationSettingsView />);
  expect(screen.getByText('You have 2 unread notifications.')).toBeTruthy();
  expect(
    screen.getByRole('link', { name: 'Open notifications' }).getAttribute('href')
  ).toBe('/notifications');
  await switchNamed('Low stock alerts');
});

it('covers the inbox loading and error states with retry', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => ok(me())));
  inbox = { ...inbox, loading: true, data: { ...(inbox.data as object), total: 0 } };
  const { unmount } = render(<NotificationSettingsView />);
  expect(screen.getByText('Checking your inbox…')).toBeTruthy();
  await switchNamed('Low stock alerts');
  unmount();
  inbox = { ...inbox, loading: false, error: 'Network failed' };
  render(<NotificationSettingsView />);
  await switchNamed('Low stock alerts');
  const alert = screen.getByText(/Network failed/);
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
  expect(refresh).toHaveBeenCalled();
});

it('email switches: off by default, saved on the email channel, locked while in-app is off', async () => {
  user = { role: 'tenant_owner', tenantId: 't1', token: 'tok' };
  const cats = categories.map((c) =>
    c.key === 'stock' || c.key === 'expiry' ? { ...c, channels: ['inApp', 'email'] } : c
  );
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(ok(me({ expiry: { inApp: false } }, cats)))
    .mockResolvedValueOnce(ok(me({ stock: { email: true }, expiry: { inApp: false } }, cats)));
  vi.stubGlobal('fetch', fetchMock);
  render(<NotificationSettingsView />);
  const emailList = await screen.findByRole('list', { name: 'Email notification types' });
  const [stockEmail, expiryEmail] = within(emailList).getAllByRole('switch');
  expect(stockEmail.getAttribute('aria-checked')).toBe('false');
  expect(expiryEmail.getAttribute('aria-disabled')).toBe('true');
  expect(emailList.textContent).toMatch(/Turn the in-app switch back on first/);
  fireEvent.click(expiryEmail);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.click(stockEmail);
  await waitFor(() => expect(stockEmail.getAttribute('aria-checked')).toBe('true'));
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ notifications: { stock: { email: true } } });
});

it('platform admins get approvals / system switches with the always-on note', async () => {
  user = { role: 'super_admin', tenantId: null, token: 'tok' };
  const platformCats = [
    { key: 'approvals', label: 'Products and reviews awaiting approval', channels: ['inApp'], available: true, platform: true, description: 'New products and reviews waiting for platform review.' },
    { key: 'system', label: 'System notices and occasion requests', channels: ['inApp'], available: true, platform: true, description: 'Urgent security and critical notices always arrive, even with this off.' },
  ];
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok(me({ system: { inApp: false } }, platformCats))));
  render(<NotificationSettingsView />);
  const system = await switchNamed('System notices and occasion requests');
  expect(system.getAttribute('aria-checked')).toBe('false');
  const describedBy = system.getAttribute('aria-describedby') || '';
  expect(document.getElementById(describedBy.split(' ')[0])?.textContent).toMatch(/always arrive/);
  expect((await switchNamed('Products and reviews awaiting approval')).getAttribute('aria-checked')).toBe('true');
});
