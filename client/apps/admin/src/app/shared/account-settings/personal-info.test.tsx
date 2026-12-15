// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { MyAccount } from './account-api';

const updateMyAccount = vi.fn();
vi.mock('./account-api', async (orig) => ({
  ...(await orig<typeof import('./account-api')>()),
  updateMyAccount: (...args: unknown[]) => updateMyAccount(...args),
  uploadMyAvatar: vi.fn(),
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

import { PersonalInfoForm } from './personal-info';

afterEach(() => {
  cleanup();
  updateMyAccount.mockReset();
});

const account: MyAccount = {
  id: 'u1',
  firstName: 'Ada',
  lastName: 'Obi',
  displayName: 'Ada Obi',
  email: 'ada@wyncity.ng',
  phone: '',
  avatarUrl: '',
  role: 'tenant_admin',
  status: 'active',
  emailVerified: true,
  mfaEnabled: false,
  mfaEnabledAt: null, mfaBackupCodesRemaining: 0,
  createdAt: '2025-01-02T00:00:00Z',
  lastLogin: null,
  tenant: { name: 'Wyn City', slug: 'wyncity', host: 'wyncity.drinksharbour.com' },
};

it('shows the real account, read-only email/role/business', () => {
  render(<PersonalInfoForm account={account} token="tok" onSaved={vi.fn()} />);
  expect((screen.getByLabelText('First name') as HTMLInputElement).value).toBe('Ada');
  const email = screen.getByLabelText('Email') as HTMLInputElement;
  expect(email.value).toBe('ada@wyncity.ng');
  expect(email.readOnly).toBe(true);
  expect((screen.getByLabelText('Role') as HTMLInputElement).value).toBe('Admin');
  expect((screen.getByLabelText('Business') as HTMLInputElement).value).toBe('Wyn City · wyncity.drinksharbour.com');
  expect((screen.getByRole('button', { name: /save details/i }) as HTMLButtonElement).disabled).toBe(true);
});

it('validates before saving and does not call the API on errors', async () => {
  render(<PersonalInfoForm account={account} token="tok" onSaved={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: /save details/i }));
  expect(await screen.findByText('Enter your first name.')).toBeTruthy();
  expect(updateMyAccount).not.toHaveBeenCalled();
});

it('saves to the API and hands back the saved account', async () => {
  const saved = { ...account, phone: '+2348012345678' };
  updateMyAccount.mockResolvedValue(saved);
  const onSaved = vi.fn();
  render(<PersonalInfoForm account={account} token="tok" onSaved={onSaved} />);
  fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+2348012345678' } });
  fireEvent.click(screen.getByRole('button', { name: /save details/i }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  expect(updateMyAccount).toHaveBeenCalledWith('tok', { firstName: 'Ada', lastName: 'Obi', phone: '+2348012345678' });
});

it('shows the server error when saving fails', async () => {
  updateMyAccount.mockRejectedValue(new Error('Invalid phone number format'));
  render(<PersonalInfoForm account={account} token="tok" onSaved={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Okafor' } });
  fireEvent.click(screen.getByRole('button', { name: /save details/i }));
  expect((await screen.findByRole('alert')).textContent).toContain('Invalid phone number format');
});
