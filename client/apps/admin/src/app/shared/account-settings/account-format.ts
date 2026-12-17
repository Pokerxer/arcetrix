// app/shared/account-settings/account-format.ts — labels and validation for
// the signed-in user's account screens. Pure functions; tested beside this file.
import type { AccountTenant, AccountUpdate } from './account-api';

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super admin',
  admin: 'Platform admin',
  tenant_owner: 'Owner',
  tenant_admin: 'Admin',
  tenant_staff: 'Staff',
  customer: 'Customer',
};

export function roleLabel(role: string): string {
  if (ROLE_LABELS[role]) return ROLE_LABELS[role];
  const words = role.replace(/_/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Unknown role';
}

/** "Wyn City · wyncity.drinksharbour.com", or the platform for platform staff. */
export function workspaceLabel(tenant: AccountTenant | null): {
  name: string;
  host: string;
} {
  if (!tenant)
    return { name: 'Arcetrix platform', host: 'Platform administration' };
  return { name: tenant.name, host: tenant.host };
}

const STATUS_LABELS: Record<string, { label: string; tone: 'good' | 'bad' | 'neutral' }> = {
  active: { label: 'Active', tone: 'good' },
  inactive: { label: 'Inactive', tone: 'bad' },
  suspended: { label: 'Suspended', tone: 'bad' },
  deleted: { label: 'Deleted', tone: 'bad' },
};

/** Account status as a label plus a tone for its dot/badge. */
export function statusLabel(status: string): {
  label: string;
  tone: 'good' | 'bad' | 'neutral';
} {
  const key = status.trim().toLowerCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  if (!key) return { label: 'Status unknown', tone: 'neutral' };
  const words = key.replace(/_/g, ' ');
  return { label: words[0].toUpperCase() + words.slice(1), tone: 'neutral' };
}

/** "14 Dec 2026, 09:00" — for last sign-in, where the time matters. */
export function formatAccountDateTime(value: string | null): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatAccountDate(value: string | null): string {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

const PHONE = /^\+?\d{7,15}$/;

export function validateAccountUpdate(
  values: AccountUpdate
): FieldErrors<keyof AccountUpdate> {
  const errors: FieldErrors<keyof AccountUpdate> = {};
  const first = values.firstName.trim();
  const last = values.lastName.trim();
  if (!first) errors.firstName = 'Enter your first name.';
  else if (first.length > 50) errors.firstName = 'Use 50 characters or fewer.';
  if (last.length > 50) errors.lastName = 'Use 50 characters or fewer.';
  const phone = values.phone.replace(/[\s()-]/g, '');
  if (phone && !PHONE.test(phone)) {
    errors.phone =
      'Enter digits only, optionally starting with +, e.g. +2348012345678.';
  }
  return errors;
}

export interface PasswordValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/** Mirrors server/services/user.service.js changePassword rules. */
export const PASSWORD_RULES: {
  id: string;
  label: string;
  test: (v: string) => boolean;
}[] = [
  { id: 'length', label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { id: 'lower', label: 'A lowercase letter', test: (v) => /[a-z]/.test(v) },
  { id: 'upper', label: 'An uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { id: 'digit', label: 'A number', test: (v) => /\d/.test(v) },
  {
    id: 'special',
    label: 'One of @ $ ! % * ? &',
    test: (v) => /[@$!%*?&]/.test(v),
  },
];

export function validatePasswordChange(
  values: PasswordValues
): FieldErrors<keyof PasswordValues> {
  const errors: FieldErrors<keyof PasswordValues> = {};
  if (!values.currentPassword)
    errors.currentPassword = 'Enter your current password.';
  if (!values.newPassword) errors.newPassword = 'Enter a new password.';
  else if (!PASSWORD_RULES.every((rule) => rule.test(values.newPassword)))
    errors.newPassword =
      'The new password does not meet every requirement below.';
  else if (values.newPassword === values.currentPassword)
    errors.newPassword = 'Choose a password different from your current one.';
  if (values.confirmPassword !== values.newPassword)
    errors.confirmPassword = 'The passwords do not match.';
  return errors;
}

export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Server limit on POST /api/users/avatar. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export function validateAvatarFile(file: File): string {
  if (!AVATAR_TYPES.includes(file.type))
    return 'Choose a JPEG, PNG or WebP image.';
  if (file.size > AVATAR_MAX_BYTES) return 'Choose an image of 2 MB or less.';
  return '';
}
