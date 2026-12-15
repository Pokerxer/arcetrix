// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ fetchMySecurityActivity: vi.fn() }));
vi.mock('./account-security-api', () => api);

import SecurityActivity from './security-activity';

afterEach(() => {
  cleanup();
  api.fetchMySecurityActivity.mockReset();
});

it('lists own events with failures marked, and an empty state', async () => {
  api.fetchMySecurityActivity.mockResolvedValueOnce([
    { id: 'e1', action: 'ACCOUNT_SIGN_IN_FAILED', label: 'Failed sign-in (wrong password)', result: 'failure', at: '2026-12-15T09:00:00Z', device: 'Chrome on Windows', ipAddress: '1.2.3.x' },
    { id: 'e2', action: 'ACCOUNT_SIGN_IN', label: 'Signed in', result: 'success', at: '2026-12-15T09:01:00Z', device: null, ipAddress: null },
  ]);
  const { unmount } = render(<SecurityActivity token="tok" />);
  expect(await screen.findByText('Failed sign-in (wrong password)')).toBeTruthy();
  expect(screen.getByText('(failed)')).toBeTruthy();
  expect(screen.getByText(/Chrome on Windows · IP 1\.2\.3\.x/)).toBeTruthy();
  unmount();
  api.fetchMySecurityActivity.mockResolvedValueOnce([]);
  render(<SecurityActivity token="tok" />);
  expect(await screen.findByText(/No security activity recorded yet/)).toBeTruthy();
});

it('shows an error with retry', async () => {
  api.fetchMySecurityActivity.mockRejectedValueOnce(new Error('Unable to reach the server.'));
  render(<SecurityActivity token="tok" />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/Unable to reach/);
  api.fetchMySecurityActivity.mockResolvedValueOnce([]);
  fireEvent.click(screen.getByRole('button', { name: /retry/i }));
  expect(await screen.findByText(/No security activity/)).toBeTruthy();
});
