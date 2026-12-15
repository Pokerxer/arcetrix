// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { MyAccountState } from '@/app/shared/account-settings/use-my-account';

const state = vi.hoisted(() => ({ current: {} as Partial<MyAccountState> }));
vi.mock('@/app/shared/account-settings/use-my-account', () => ({
  useMyAccount: () => state.current,
}));

import ProfileView from './profile-view';

afterEach(cleanup);

const account = {
  id: 'u1', firstName: 'Ada', lastName: 'Obi', displayName: 'Ada Obi', email: 'ada@wyncity.ng',
  phone: '+2348012345678', avatarUrl: '', role: 'tenant_owner', status: 'active', emailVerified: true,
  mfaEnabled: true, mfaEnabledAt: '2026-11-01T00:00:00Z', mfaBackupCodesRemaining: 0, createdAt: '2025-01-02T00:00:00Z',
  lastLogin: '2026-12-14T09:00:00Z', tenant: { name: 'Wyn City', slug: 'wyncity', host: 'wyncity.drinksharbour.com' },
};

const section = (name: string) => within(screen.getByRole('region', { name }));

it('renders the signed-in user, not template posts/followers', () => {
  state.current = { account, loading: false, error: '', reload: vi.fn() };
  render(<ProfileView />);
  expect(screen.getByRole('heading', { level: 1, name: 'Ada Obi' })).toBeTruthy();
  expect(screen.getAllByText('ada@wyncity.ng').length).toBeGreaterThan(0);
  expect(screen.getByText('Wyn City · wyncity.drinksharbour.com')).toBeTruthy();
  expect(screen.getAllByText('Owner').length).toBeGreaterThan(0);
  expect(section('Contact').getByText('Verified')).toBeTruthy();
  expect(section('Contact').getByText('+2348012345678')).toBeTruthy();
  expect(section('Workspace').getByText('Active')).toBeTruthy();
  expect(section('Security').getByText('On')).toBeTruthy();
  expect(section('Security').getByText('since 1 Nov 2026')).toBeTruthy();
  expect(section('Security').getByText('2 Jan 2025')).toBeTruthy();
  expect(section('Security').getByText(/14 Dec 2026/)).toBeTruthy();
  expect(screen.queryByText(/followers/i)).toBeNull();
  // No nudges when phone and two-factor are already set up.
  expect(screen.queryByRole('link', { name: /add a phone number/i })).toBeNull();
  expect(screen.queryByRole('link', { name: /turn on two-factor/i })).toBeNull();
});

it('links to Account Settings and Password & Security', () => {
  state.current = { account, loading: false, error: '', reload: vi.fn() };
  render(<ProfileView />);
  const shortcuts = within(screen.getByRole('navigation', { name: 'Account shortcuts' }));
  expect(shortcuts.getByRole('link', { name: /account settings/i }).getAttribute('href')).toBe(
    '/profile/settings'
  );
  expect(shortcuts.getByRole('link', { name: /password & security/i }).getAttribute('href')).toBe(
    '/profile/security'
  );
  expect(screen.getByRole('link', { name: 'Edit contact details' }).getAttribute('href')).toBe(
    '/profile/settings'
  );
  expect(screen.getByRole('link', { name: 'Manage password and security' }).getAttribute('href')).toBe(
    '/profile/security'
  );
});

it('flags missing details and prompts the next step', () => {
  state.current = {
    account: {
      ...account, phone: '', emailVerified: false, mfaEnabled: false, mfaEnabledAt: null,
      lastLogin: null, status: 'suspended', tenant: null, role: 'super_admin',
    },
    loading: false, error: '', reload: vi.fn(),
  };
  render(<ProfileView />);
  expect(section('Contact').getByText('Not verified')).toBeTruthy();
  expect(section('Contact').getByText('Not added')).toBeTruthy();
  expect(screen.getByRole('link', { name: /add a phone number/i }).getAttribute('href')).toBe('/profile/settings');
  expect(section('Security').getByText('Off')).toBeTruthy();
  expect(section('Security').getByText('Not recorded')).toBeTruthy();
  expect(screen.getByRole('link', { name: /turn on two-factor/i }).getAttribute('href')).toBe(
    '/profile/security'
  );
  expect(section('Workspace').getByText('Suspended')).toBeTruthy();
  expect(section('Workspace').getByText('Arcetrix platform')).toBeTruthy();
  expect(screen.getAllByText('Super admin').length).toBeGreaterThan(0);
});

it('shows loading and a retryable error', () => {
  state.current = { account: null, loading: true, error: '', reload: vi.fn() };
  const { rerender } = render(<ProfileView />);
  expect(screen.getByRole('status').textContent).toContain('Loading your profile');
  const reload = vi.fn();
  state.current = { account: null, loading: false, error: 'Unable to reach the server.', reload };
  rerender(<ProfileView />);
  expect(screen.getByRole('alert').textContent).toContain('Unable to reach the server.');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(reload).toHaveBeenCalled();
});

it('shows an empty state with retry when no account came back', () => {
  const reload = vi.fn();
  state.current = { account: null, loading: false, error: '', reload };
  render(<ProfileView />);
  expect(screen.getByRole('heading', { name: 'No profile to show' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(reload).toHaveBeenCalled();
});
