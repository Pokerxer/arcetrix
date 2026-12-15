// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { MyAccount } from './account-api';

const api = vi.hoisted(() => ({
  startMfaSetup: vi.fn(),
  confirmMfaSetup: vi.fn(),
  disableMfa: vi.fn(),
}));
vi.mock('./account-api', async (orig) => ({
  ...(await orig<typeof import('./account-api')>()),
  ...api,
}));
const securityApi = vi.hoisted(() => ({ regenerateBackupCodes: vi.fn() }));
vi.mock('./account-security-api', () => securityApi);

import MfaSettings from './mfa-settings';

afterEach(() => {
  cleanup();
  Object.values(api).forEach((fn) => fn.mockReset());
  securityApi.regenerateBackupCodes.mockReset();
});

const account = {
  id: 'u1', firstName: 'Ada', lastName: 'Obi', displayName: 'Ada Obi', email: 'ada@wyncity.ng',
  phone: '', avatarUrl: '', role: 'tenant_admin', status: 'active', emailVerified: true,
  mfaEnabled: false, mfaEnabledAt: null, mfaBackupCodesRemaining: 0, createdAt: null, lastLogin: null, tenant: null,
} satisfies MyAccount;

it('sets up two-factor and shows the backup codes once', async () => {
  api.startMfaSetup.mockResolvedValue({ secret: 'JBSWY3DPEHPK3PXP', otpauthUrl: 'otpauth://totp/Arcetrix:ada?secret=JBSWY3DPEHPK3PXP' });
  api.confirmMfaSetup.mockResolvedValue(['AAAA1111', 'BBBB2222']);
  const onChanged = vi.fn();
  render(<MfaSettings account={account} token="tok" onChanged={onChanged} />);
  expect(screen.getByText('Off')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /set up two-factor/i }));
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  expect(screen.getByRole('alert').textContent).toMatch(/current password/);
  expect(api.startMfaSetup).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'Pw!12345' } });
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeTruthy();
  expect(api.startMfaSetup).toHaveBeenCalledWith('tok', 'Pw!12345');
  fireEvent.click(screen.getByRole('button', { name: /verify and turn on/i }));
  expect(screen.getByRole('alert').textContent).toMatch(/6-digit/);
  expect(api.confirmMfaSetup).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: /verify and turn on/i }));
  expect(await screen.findByText('AAAA1111')).toBeTruthy();
  expect(api.confirmMfaSetup).toHaveBeenCalledWith('tok', '123456');
  fireEvent.click(screen.getByRole('button', { name: /i saved my codes/i }));
  expect(onChanged).toHaveBeenCalled();
});

it('turns two-factor off with a code', async () => {
  api.disableMfa.mockResolvedValue(undefined);
  const onChanged = vi.fn();
  render(<MfaSettings account={{ ...account, mfaEnabled: true, mfaEnabledAt: '2026-11-01T00:00:00Z' }} token="tok" onChanged={onChanged} />);
  expect(screen.getByText(/On since/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /turn off two-factor/i }));
  fireEvent.change(screen.getByLabelText('Authenticator or backup code'), { target: { value: 'AAAA1111' } });
  fireEvent.click(screen.getByRole('button', { name: /^turn off$/i }));
  expect(screen.getByRole('alert').textContent).toMatch(/current password/);
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'Pw!12345' } });
  fireEvent.click(screen.getByRole('button', { name: /^turn off$/i }));
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
  expect(api.disableMfa).toHaveBeenCalledWith('tok', 'AAAA1111', 'Pw!12345');
});

it('turning two-factor on or off asks for a fresh session token', async () => {
  api.disableMfa.mockResolvedValue(undefined);
  const rotated = vi.fn();
  render(<MfaSettings account={{ ...account, mfaEnabled: true, mfaEnabledAt: '2026-11-01T00:00:00Z' }} token="tok" onChanged={vi.fn()} onTokensRotated={rotated} />);
  fireEvent.click(screen.getByRole('button', { name: /turn off two-factor/i }));
  fireEvent.change(screen.getByLabelText('Authenticator or backup code'), { target: { value: '123456' } });
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'Pw!12345' } });
  fireEvent.click(screen.getByRole('button', { name: /^turn off$/i }));
  await waitFor(() => expect(rotated).toHaveBeenCalledTimes(1));
});

it('shows the remaining backup codes and regenerates them once with the password', async () => {
  securityApi.regenerateBackupCodes.mockResolvedValue(['CCCC3333', 'DDDD4444']);
  const onAccount = vi.fn();
  render(<MfaSettings account={{ ...account, mfaEnabled: true, mfaEnabledAt: '2026-11-01T00:00:00Z', mfaBackupCodesRemaining: 1 }} token="tok" onChanged={vi.fn()} onAccount={onAccount} />);
  expect(screen.getByText(/1 unused code left/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /create new codes/i }));
  expect(screen.getByText(/old backup codes stop working/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /create new codes/i }));
  expect(screen.getByRole('alert').textContent).toMatch(/current password/);
  expect(securityApi.regenerateBackupCodes).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'Pw!12345' } });
  fireEvent.click(screen.getByRole('button', { name: /create new codes/i }));
  expect(await screen.findByText('CCCC3333')).toBeTruthy();
  expect(securityApi.regenerateBackupCodes).toHaveBeenCalledWith('tok', 'Pw!12345');
  expect(onAccount).toHaveBeenCalledWith(expect.objectContaining({ mfaBackupCodesRemaining: 2 }));
  fireEvent.click(screen.getByRole('button', { name: /i saved my codes/i }));
  expect(screen.queryByText('CCCC3333')).toBeNull();
});

it('warns when no backup codes are left', () => {
  render(<MfaSettings account={{ ...account, mfaEnabled: true, mfaEnabledAt: '2026-11-01T00:00:00Z', mfaBackupCodesRemaining: 0 }} token="tok" onChanged={vi.fn()} />);
  expect(screen.getByText(/No backup codes left/)).toBeTruthy();
});
