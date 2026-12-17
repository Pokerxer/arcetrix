// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchMySessions: vi.fn(),
  revokeMySession: vi.fn(),
  revokeMyOtherSessions: vi.fn(),
}));
vi.mock('./account-security-api', () => api);

import ActiveSessions from './active-sessions';

afterEach(() => {
  cleanup();
  Object.values(api).forEach((fn) => fn.mockReset());
});

const sessions = [
  { id: 'a'.repeat(24), device: 'Chrome on macOS', ipAddress: '102.89.4.x', signedInAt: '2026-12-01T10:00:00Z', lastUsedAt: '2026-12-15T10:00:00Z', current: true },
  { id: 'b'.repeat(24), device: 'Safari on iOS', ipAddress: null, signedInAt: '2026-12-02T10:00:00Z', lastUsedAt: '2026-12-14T10:00:00Z', current: false },
];

it('lists devices, marks this device and confirms before signing one out', async () => {
  api.fetchMySessions.mockResolvedValue({ sessions, currentIdentified: true });
  api.revokeMySession.mockResolvedValue({ current: false });
  render(<ActiveSessions token="tok" />);
  expect(screen.getByText(/loading your sessions/i)).toBeTruthy();
  expect(await screen.findByText('Chrome on macOS')).toBeTruthy();
  expect(screen.getByText('This device')).toBeTruthy();
  expect(screen.getByText(/IP 102\.89\.4\.x/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sign out Safari on iOS' }));
  expect(api.revokeMySession).not.toHaveBeenCalled();
  expect(screen.getByRole('alertdialog').textContent).toMatch(/Sign out Safari on iOS\?/);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('alertdialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Sign out Safari on iOS' }));
  fireEvent.click(screen.getByRole('button', { name: /^sign out$/i }));
  await waitFor(() => expect(api.revokeMySession).toHaveBeenCalledWith('tok', 'b'.repeat(24)));
  expect(await screen.findByText(/Safari on iOS was signed out/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Sign out Safari on iOS' })).toBeNull();
});

it('signs out other sessions after confirmation and refreshes this device\'s token', async () => {
  api.fetchMySessions.mockResolvedValue({ sessions, currentIdentified: true });
  api.revokeMyOtherSessions.mockResolvedValue({ revokedCount: 1, keptCurrent: true });
  const rotated = vi.fn();
  render(<ActiveSessions token="tok" onTokensRotated={rotated} />);
  fireEvent.click(await screen.findByRole('button', { name: /sign out other sessions/i }));
  expect(screen.getByRole('alertdialog').textContent).toMatch(/You stay signed in here/);
  fireEvent.click(screen.getByRole('button', { name: /^sign out$/i }));
  expect(await screen.findByText('Signed out 1 other session.')).toBeTruthy();
  expect(rotated).toHaveBeenCalledTimes(1);
  expect(api.fetchMySessions).toHaveBeenCalledTimes(2);
});

it('shows a retryable error and an action error without losing the list', async () => {
  api.fetchMySessions.mockRejectedValueOnce(new Error('Unable to reach the server.'));
  render(<ActiveSessions token="tok" />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/Unable to reach/);
  api.fetchMySessions.mockResolvedValue({ sessions, currentIdentified: true });
  fireEvent.click(screen.getByRole('button', { name: /retry/i }));
  expect(await screen.findByText('Safari on iOS')).toBeTruthy();
  api.revokeMySession.mockRejectedValue(new Error('Session not found'));
  fireEvent.click(screen.getByRole('button', { name: 'Sign out Safari on iOS' }));
  fireEvent.click(screen.getByRole('button', { name: /^sign out$/i }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Session not found/);
  expect(screen.getByText('Safari on iOS')).toBeTruthy();
});

it('empty state, and no "this device" guess for legacy sign-ins', async () => {
  api.fetchMySessions.mockResolvedValueOnce({ sessions: [], currentIdentified: false });
  const { unmount } = render(<ActiveSessions token="tok" />);
  expect(await screen.findByText(/No active sessions/)).toBeTruthy();
  unmount();
  api.fetchMySessions.mockResolvedValueOnce({ sessions: sessions.map((s) => ({ ...s, current: false })), currentIdentified: false });
  render(<ActiveSessions token="tok" />);
  expect(await screen.findByText(/before device tracking started/)).toBeTruthy();
  expect(screen.queryByText('This device')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /sign out other sessions/i }));
  expect(screen.getByRole('alertdialog').textContent).toMatch(/may need to sign in again here too/);
});
