import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AccountApiError,
  changeMyPassword,
  fetchMyAccount,
  normalizeAccount,
  disableMfa,
  removeMyAvatar,
  startMfaSetup,
  updateMyAccount,
  uploadMyAvatar,
} from './account-api';

const raw = {
  _id: 'u1',
  email: 'ada@wyncity.ng',
  firstName: 'Ada',
  lastName: 'Obi',
  displayName: 'Ada Obi',
  phone: '+2348012345678',
  avatar: { url: 'https://res.cloudinary.com/x/a.png', publicId: 'a' },
  role: 'tenant_admin',
  status: 'active',
  isEmailVerified: true,
  mfaEnabled: true,
  mfaEnabledAt: '2026-11-01T00:00:00Z',
  createdAt: '2025-01-02T00:00:00Z',
  lastLogin: '2026-12-14T09:00:00Z',
  tenant: { _id: 't1', name: 'Wyn City', slug: 'wyncity', subdomain: 'wyncity.drinksharbour.com' },
};

const ok = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('normalizeAccount', () => {
  it('maps the /users/me payload', () => {
    const a = normalizeAccount(raw);
    expect(a).toMatchObject({
      id: 'u1',
      displayName: 'Ada Obi',
      avatarUrl: 'https://res.cloudinary.com/x/a.png',
      emailVerified: true,
      mfaEnabled: true,
      tenant: { name: 'Wyn City', slug: 'wyncity', host: 'wyncity.drinksharbour.com' },
    });
  });
  it('tolerates a string avatar, missing names and no tenant', () => {
    const a = normalizeAccount({ _id: 'u2', email: 'ops@arcetrix.io', avatar: 'https://x.io/p.png', tenant: null });
    expect(a.displayName).toBe('ops');
    expect(a.avatarUrl).toBe('https://x.io/p.png');
    expect(a.tenant).toBeNull();
    expect(a.lastLogin).toBeNull();
  });
  it('rejects a payload with no id or email', () => {
    expect(() => normalizeAccount({ email: 'x' })).toThrow(AccountApiError);
  });
});

describe('requests', () => {
  it('reads /me with the bearer token only', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok(raw));
    vi.stubGlobal('fetch', fetchMock);
    await fetchMyAccount('tok');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/users\/me$/);
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(init.method).toBe('GET');
  });

  it('saves details with PUT /me (no id, no role) and uses the returned /me shape', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok({ ...raw, phone: '+2348012345678' }));
    vi.stubGlobal('fetch', fetchMock);
    const saved = await updateMyAccount('tok', { firstName: ' Ada ', lastName: 'Obi', phone: '+234 (801) 234-5678' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/api\/users\/me$/);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ firstName: 'Ada', lastName: 'Obi', phone: '+2348012345678' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(saved.phone).toBe('+2348012345678');
  });

  it('uploads the photo as multipart `avatar` to POST /users/avatar; removes with DELETE', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(ok({ avatar: { url: 'https://res.cloudinary.com/x/new.png' }, avatarUrl: 'https://res.cloudinary.com/x/new.png' }))
      .mockResolvedValueOnce(ok({ avatar: null, avatarUrl: null }));
    vi.stubGlobal('fetch', fetchMock);
    const url = await uploadMyAvatar('tok', new File(['x'], 'me.png', { type: 'image/png' }));
    expect(url).toBe('https://res.cloudinary.com/x/new.png');
    const [uploadUrl, uploadInit] = fetchMock.mock.calls[0];
    expect(uploadUrl).toMatch(/\/api\/users\/avatar$/);
    expect(uploadInit.method).toBe('POST');
    expect(uploadInit.body).toBeInstanceOf(FormData);
    expect((uploadInit.body as FormData).get('avatar')).toBeInstanceOf(File);
    expect(uploadInit.headers['Content-Type']).toBeUndefined();
    await removeMyAvatar('tok');
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/users\/avatar$/);
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  });

  it('sends the current password with MFA enable and disable', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(ok({ secret: 'S', otpauthUrl: 'otpauth://totp/x?secret=S' }))
      .mockResolvedValueOnce(ok({ message: 'MFA disabled successfully' }));
    vi.stubGlobal('fetch', fetchMock);
    await startMfaSetup('tok', 'Pw!12345');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ currentPassword: 'Pw!12345' });
    await disableMfa('tok', ' 123456 ', 'Pw!12345');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ code: '123456', currentPassword: 'Pw!12345' });
  });

  it('surfaces the server message on failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, message: 'Current password is incorrect' }), { status: 400 })
      )
    );
    await expect(changeMyPassword('tok', 'a', 'b')).rejects.toThrow('Current password is incorrect');
  });

  it('refuses to call without a token', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchMyAccount('')).rejects.toThrow(/session has expired/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
