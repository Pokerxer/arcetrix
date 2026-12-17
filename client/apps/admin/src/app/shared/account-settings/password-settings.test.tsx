// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const changeMyPassword = vi.fn();
vi.mock('./account-api', async (orig) => ({
  ...(await orig<typeof import('./account-api')>()),
  changeMyPassword: (...args: unknown[]) => changeMyPassword(...args),
}));
vi.mock('@/utils/sign-out', () => ({ signOutAndRevoke: vi.fn() }));

import { PasswordForm } from './password-settings';

afterEach(() => {
  cleanup();
  changeMyPassword.mockReset();
});

function fill(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: /update password/i }));
}

it('blocks weak or mismatched passwords locally', async () => {
  render(<PasswordForm token="tok" onChanged={vi.fn()} />);
  fill('Old!pass1', 'weak', 'weaker');
  expect(await screen.findByText(/does not meet every requirement/)).toBeTruthy();
  expect(screen.getByText('The passwords do not match.')).toBeTruthy();
  expect(changeMyPassword).not.toHaveBeenCalled();
});

it('changes the password, then tells the user they will be signed out', async () => {
  changeMyPassword.mockResolvedValue(undefined);
  const onChanged = vi.fn();
  render(<PasswordForm token="tok" onChanged={onChanged} />);
  fill('Old!pass1', 'Newpass1!', 'Newpass1!');
  expect(await screen.findByText('Password changed')).toBeTruthy();
  expect(changeMyPassword).toHaveBeenCalledWith('tok', 'Old!pass1', 'Newpass1!');
  fireEvent.click(screen.getByRole('button', { name: /sign in again/i }));
  expect(onChanged).toHaveBeenCalled();
});

it('shows the server error', async () => {
  changeMyPassword.mockRejectedValue(new Error('Current password is incorrect'));
  render(<PasswordForm token="tok" onChanged={vi.fn()} />);
  fill('Wrong!pass1', 'Newpass1!', 'Newpass1!');
  expect((await screen.findByRole('alert')).textContent).toContain('Current password is incorrect');
});
