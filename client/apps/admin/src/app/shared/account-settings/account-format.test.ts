import { describe, expect, it } from 'vitest';
import {
  formatAccountDateTime,
  roleLabel,
  statusLabel,
  validateAccountUpdate,
  validateAvatarFile,
  validatePasswordChange,
  workspaceLabel,
} from './account-format';

describe('account-format', () => {
  it('labels account status with a tone', () => {
    expect(statusLabel('active')).toEqual({ label: 'Active', tone: 'good' });
    expect(statusLabel('Suspended')).toEqual({ label: 'Suspended', tone: 'bad' });
    expect(statusLabel('on_hold')).toEqual({ label: 'On hold', tone: 'neutral' });
    expect(statusLabel('')).toEqual({ label: 'Status unknown', tone: 'neutral' });
  });

  it('formats a sign-in date with its time', () => {
    expect(formatAccountDateTime(null)).toBe('Not recorded');
    expect(formatAccountDateTime('nope')).toBe('Not recorded');
    expect(formatAccountDateTime('2026-12-14T09:00:00Z')).toMatch(/14 Dec 2026/);
  });

  it('labels roles and workspaces', () => {
    expect(roleLabel('tenant_owner')).toBe('Owner');
    expect(roleLabel('regional_manager')).toBe('Regional manager');
    expect(workspaceLabel({ name: 'Wyn City', slug: 'wyncity', host: 'wyncity.drinksharbour.com' })).toEqual({
      name: 'Wyn City',
      host: 'wyncity.drinksharbour.com',
    });
    expect(workspaceLabel(null).name).toBe('Arcetrix platform');
  });

  it('validates the details form', () => {
    expect(validateAccountUpdate({ firstName: ' ', lastName: '', phone: '' })).toEqual({
      firstName: 'Enter your first name.',
    });
    expect(validateAccountUpdate({ firstName: 'Ada', lastName: '', phone: '08012' }).phone).toBeTruthy();
    expect(validateAccountUpdate({ firstName: 'Ada', lastName: 'Obi', phone: '+234 801 234 5678' })).toEqual({});
  });

  it('mirrors the server password rules', () => {
    const base = { currentPassword: 'Old!pass1', confirmPassword: 'Newpass1!' };
    expect(validatePasswordChange({ ...base, newPassword: 'Newpass1!' })).toEqual({});
    expect(validatePasswordChange({ ...base, newPassword: 'newpass1!', confirmPassword: 'newpass1!' }).newPassword).toBeTruthy();
    expect(validatePasswordChange({ ...base, newPassword: 'Newpass1#', confirmPassword: 'Newpass1#' }).newPassword).toBeTruthy();
    expect(validatePasswordChange({ ...base, newPassword: 'Newpass1!', confirmPassword: 'x' }).confirmPassword).toBeTruthy();
    expect(validatePasswordChange({ currentPassword: 'Same1!aa', newPassword: 'Same1!aa', confirmPassword: 'Same1!aa' }).newPassword).toMatch(/different/);
  });

  it('checks avatar type and size', () => {
    expect(validateAvatarFile(new File(['x'], 'a.svg', { type: 'image/svg+xml' }))).toMatch(/JPEG/);
    expect(validateAvatarFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBe('');
  });
});
