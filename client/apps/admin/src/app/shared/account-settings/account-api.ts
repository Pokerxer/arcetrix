// app/shared/account-settings/account-api.ts — the signed-in user's own account
//
// Backs My Profile (/profile) and Account Settings (/profile/settings, /profile/security, /profile/notifications).
// Every call is "me": the server reads the user from the bearer token, so no
// user id or tenant id is ever sent from here (and must not be).
//
// Contract: "Contract: self-service account API" in
// docs/superpowers/specs/RESUME-core-user-account.md. All behind `protect`:
//   GET    /api/users/me                profile (tenant populated)
//   PUT    /api/users/me                firstName, lastName, phone → same shape as GET
//   POST   /api/users/avatar            multipart `avatar` (≤2 MB) → { avatar, avatarUrl }
//   DELETE /api/users/avatar            → { avatar: null, avatarUrl: null }
//   POST   /api/users/change-password   currentPassword, newPassword → reauthenticate
//   POST   /api/users/mfa/enable        currentPassword → { secret, otpauthUrl }
//   POST   /api/users/mfa/verify-setup  code → { backupCodes }
//   POST   /api/users/mfa/disable       code, currentPassword

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export interface AccountTenant {
  name: string;
  slug: string;
  /** e.g. "wyncity.drinksharbour.com" */
  host: string;
}

export interface MyAccount {
  id: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone: string;
  avatarUrl: string;
  role: string;
  status: string;
  emailVerified: boolean;
  mfaEnabled: boolean;
  mfaEnabledAt: string | null;
  /** How many unused backup codes remain (count only; 0 when MFA is off). */
  mfaBackupCodesRemaining: number;
  createdAt: string | null;
  lastLogin: string | null;
  tenant: AccountTenant | null;
}

export interface AccountUpdate {
  firstName: string;
  lastName: string;
  phone: string;
}

export interface MfaSetup {
  secret: string;
  otpauthUrl: string;
}

export class AccountApiError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
    this.name = 'AccountApiError';
  }
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const dateOrNull = (value: unknown): string | null =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;

/** Turn the raw `/api/users/me` payload into the shape the screens render. */
export function normalizeAccount(raw: unknown): MyAccount {
  if (!isRecord(raw) || !str(raw._id) || !str(raw.email)) {
    throw new AccountApiError('Your account details could not be read.', 0);
  }
  const firstName = str(raw.firstName).trim();
  const lastName = str(raw.lastName).trim();
  const fullName = [firstName, lastName].filter(Boolean).join(' ');
  const avatar = raw.avatar;
  const tenant = isRecord(raw.tenant) ? raw.tenant : null;
  const slug = tenant ? str(tenant.slug) : '';
  return {
    id: str(raw._id),
    firstName,
    lastName,
    displayName:
      fullName || str(raw.displayName).trim() || str(raw.email).split('@')[0],
    email: str(raw.email),
    phone: str(raw.phone),
    avatarUrl:
      str(raw.avatarUrl) || (isRecord(avatar) ? str(avatar.url) : str(avatar)),
    role: str(raw.role),
    status: str(raw.status),
    emailVerified: raw.isEmailVerified === true,
    mfaEnabled: raw.mfaEnabled === true,
    mfaEnabledAt: dateOrNull(raw.mfaEnabledAt),
    mfaBackupCodesRemaining:
      typeof raw.mfaBackupCodesRemaining === 'number' &&
      Number.isInteger(raw.mfaBackupCodesRemaining) &&
      raw.mfaBackupCodesRemaining >= 0
        ? raw.mfaBackupCodesRemaining
        : 0,
    createdAt: dateOrNull(raw.createdAt),
    lastLogin: dateOrNull(raw.lastLogin),
    tenant:
      tenant && str(tenant.name) && slug
        ? {
            name: str(tenant.name),
            slug,
            host: str(tenant.subdomain) || `${slug}.drinksharbour.com`,
          }
        : null,
  };
}

/** Shared "me" request (bearer only). Also used by account-security-api.ts. */
export async function request<T = unknown>(
  token: string,
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  if (!token) {
    throw new AccountApiError(
      'Your session has expired. Please sign in again.',
      401
    );
  }
  const isForm =
    typeof FormData !== 'undefined' && init.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method || 'GET',
      signal: init.signal,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      },
      body:
        init.body === undefined
          ? undefined
          : isForm
            ? (init.body as FormData)
            : JSON.stringify(init.body),
    });
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') throw error;
    throw new AccountApiError(
      'Unable to reach the server. Check your connection and try again.',
      0
    );
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok || !isRecord(body) || body.success !== true) {
    const message =
      isRecord(body) && typeof body.message === 'string' && body.message
        ? body.message
        : response.status === 401
          ? 'Your session has expired. Please sign in again.'
          : response.status === 429
            ? 'Too many attempts. Please wait a few minutes and try again.'
            : 'Something went wrong. Please try again.';
    throw new AccountApiError(message, response.status);
  }
  return body.data as T;
}

export async function fetchMyAccount(
  token: string,
  signal?: AbortSignal
): Promise<MyAccount> {
  return normalizeAccount(await request(token, '/api/users/me', { signal }));
}

/** Save the editable identity fields; the server answers with the /me shape. */
export async function updateMyAccount(
  token: string,
  update: AccountUpdate
): Promise<MyAccount> {
  return normalizeAccount(
    await request(token, '/api/users/me', {
      method: 'PUT',
      body: {
        firstName: update.firstName.trim(),
        lastName: update.lastName.trim(),
        phone: update.phone.replace(/[\s()-]/g, ''),
      },
    })
  );
}

/** Upload a new photo straight to the account (server stores it on Cloudinary). */
export async function uploadMyAvatar(
  token: string,
  file: File
): Promise<string> {
  const form = new FormData();
  form.append('avatar', file);
  const data = await request<Json>(token, '/api/users/avatar', {
    method: 'POST',
    body: form,
  });
  const url =
    isRecord(data) &&
    (str(data.avatarUrl) || (isRecord(data.avatar) ? str(data.avatar.url) : ''));
  if (!url) {
    throw new AccountApiError('The photo upload did not return an image.', 0);
  }
  return url;
}

export async function removeMyAvatar(token: string): Promise<void> {
  await request(token, '/api/users/avatar', { method: 'DELETE' });
}

/** Success invalidates every session, this one included: sign out afterwards. */
export async function changeMyPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await request(token, '/api/users/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}

export async function startMfaSetup(
  token: string,
  currentPassword: string
): Promise<MfaSetup> {
  const data = await request<Json>(token, '/api/users/mfa/enable', {
    method: 'POST',
    body: { currentPassword },
  });
  if (!isRecord(data) || !str(data.secret) || !str(data.otpauthUrl)) {
    throw new AccountApiError('Two-factor setup could not be started.', 0);
  }
  return { secret: str(data.secret), otpauthUrl: str(data.otpauthUrl) };
}

export async function confirmMfaSetup(
  token: string,
  code: string
): Promise<string[]> {
  const data = await request<Json>(token, '/api/users/mfa/verify-setup', {
    method: 'POST',
    body: { code },
  });
  return isRecord(data) && Array.isArray(data.backupCodes)
    ? data.backupCodes.filter((c): c is string => typeof c === 'string')
    : [];
}

export async function disableMfa(
  token: string,
  code: string,
  currentPassword: string
): Promise<void> {
  await request(token, '/api/users/mfa/disable', {
    method: 'POST',
    body: { code: code.trim(), currentPassword },
  });
}
