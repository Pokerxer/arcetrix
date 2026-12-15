// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import NotificationDropdown from './notification-dropdown';

const unread = {
  _id: 'n1',
  type: 'low_stock_alert',
  title: 'Wine running low',
  message: 'Wine: 5 units available.',
  priority: 'high',
  isRead: false,
  createdAt: '2026-12-10T08:00:00Z',
  metadata: {},
  actionUrl: '/inventory/stock',
  actionLabel: 'Review stock',
};
const read = { ...unread, _id: 'n2', title: 'Old notice', isRead: true };
let inbox: Record<string, unknown>;
const markRead = vi.fn(),
  markAllRead = vi.fn(),
  refresh = vi.fn();
vi.mock('@/app/shared/notifications/use-notifications', () => ({
  useNotifications: () => inbox,
}));
vi.mock('@core/hooks/use-media', () => ({ useMedia: () => false }));
vi.mock('next/link', () => ({
  default: ({ href, children, onClick, ...rest }: any) => (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
      }}
    >
      {children}
    </a>
  ),
}));
beforeEach(() => {
  inbox = {
    data: {
      notifications: [unread, read],
      total: 2,
      unreadCount: 3,
      page: 1,
      limit: 8,
    },
    loading: false,
    error: '',
    busy: false,
    refresh,
    markRead,
    markAllRead,
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const renderBell = () =>
  render(
    <NotificationDropdown>
      <button type="button" className="relative">
        bell
      </button>
    </NotificationDropdown>
  );
const open = () =>
  fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }));

it('shows the real unread count on the trigger badge and label', () => {
  renderBell();
  const trigger = screen.getByRole('button', { name: 'Notifications, 3 unread' });
  expect(trigger.textContent).toContain('3');
});

it('caps the badge at 99+ and hides it with no unread', () => {
  (inbox.data as { unreadCount: number }).unreadCount = 140;
  const { unmount } = renderBell();
  expect(screen.getByText('99+')).toBeTruthy();
  unmount();
  (inbox.data as { unreadCount: number }).unreadCount = 0;
  renderBell();
  expect(screen.getByRole('button', { name: 'Notifications' }).textContent).toBe(
    'bell'
  );
});

it('lists latest notices, marks one and all read, links to the inbox', () => {
  renderBell();
  open();
  expect(screen.getByText('Wine running low')).toBeTruthy();
  expect(screen.getByText('3 unread')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
  expect(markRead).toHaveBeenCalledWith('n1');
  fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
  expect(markAllRead).toHaveBeenCalledTimes(1);
  expect(
    screen
      .getByRole('link', { name: 'View all notifications' })
      .getAttribute('href')
  ).toBe('/notifications');
});

it('following an unread notice action marks it read and closes the bell', async () => {
  renderBell();
  open();
  fireEvent.click(screen.getAllByRole('link', { name: 'Review stock' })[0]);
  expect(markRead).toHaveBeenCalledTimes(1);
  expect(markRead).toHaveBeenCalledWith('n1');
  await waitFor(() => expect(screen.queryByText('Wine running low')).toBeNull());
});

it('does not re-mark an already read notice when its action is followed', () => {
  inbox.data = { ...(inbox.data as object), notifications: [read] };
  renderBell();
  open();
  fireEvent.click(screen.getByRole('link', { name: 'Review stock' }));
  expect(markRead).not.toHaveBeenCalled();
});

it('disables mark-all when nothing is unread and shows empty, loading and error states', () => {
  inbox.data = { notifications: [], total: 0, unreadCount: 0, page: 1, limit: 8 };
  const { unmount } = renderBell();
  open();
  expect(
    (screen.getByRole('button', { name: 'Mark all as read' }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  expect(screen.getByText('You’re all caught up')).toBeTruthy();
  unmount();
  inbox.loading = true;
  const second = renderBell();
  open();
  expect(screen.getAllByText(/Loading/).length).toBeGreaterThan(0);
  second.unmount();
  inbox.loading = false;
  inbox.error = 'Network failed';
  renderBell();
  open();
  expect(screen.getByRole('alert').textContent).toContain('Network failed');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(refresh).toHaveBeenCalled();
});
