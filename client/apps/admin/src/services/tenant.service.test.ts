import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteAdminTenants, buildTenantFormData, resendOwnerInvite, ownerInviteMessage } from './tenant.service';

afterEach(() => vi.unstubAllGlobals());
describe('tenant management requests', () => {
  it('bulk deletion persists successes and preserves failed and protected tenants', async () => {
    const fetcher = vi.fn(async (url: string) => new Response(JSON.stringify({ message: 'In use' }), { status: url.endsWith('/bad') ? 409 : 200 }));
    vi.stubGlobal('fetch', fetcher);
    const result = await deleteAdminTenants('token', [
      { _id: 'ok', isSystemTenant: false }, { _id: 'bad' }, { _id: 'system', isSystemTenant: true },
    ]);
    expect(result.deletedIds).toEqual(['ok']);
    expect(result.failures.map((f) => f.id)).toEqual(['bad', 'system']);
    expect(fetcher.mock.calls.map(([url]) => url.split('/').pop())).toEqual(['ok', 'bad']);
  });
  it('serializes explicit clearing and nested bank accounts without losing values', () => {
    const form = buildTenantFormData({ name: 'Store', slug: 'store', packMarkupPercentage: '', enforceAgeVerification: false, bankAccounts: [{ accountNumber: '0123456789' }] });
    expect(form.get('packMarkupPercentage')).toBe('');
    expect(form.get('enforceAgeVerification')).toBe('false');
    expect(JSON.parse(String(form.get('bankAccounts')))).toEqual([{ accountNumber: '0123456789' }]);
  });
  it('resends the owner invite with a POST to the tenant resend endpoint', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ data: { ownerInvite: { email: 'o@a.ng', emailSent: true, setupLinkIncluded: true } } }), { status: 200 }));
    vi.stubGlobal('fetch', fetcher);
    const result = await resendOwnerInvite('token', 't1');
    expect(result.ownerInvite.email).toBe('o@a.ng');
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url.endsWith('/api/tenants/admin/t1/resend-invite')).toBe(true);
    expect(init.method).toBe('POST');
  });
  it('surfaces the server message when a resend is refused', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'This tenant has no owner account.' }), { status: 409 })));
    await expect(resendOwnerInvite('token', 't1')).rejects.toThrow('This tenant has no owner account.');
  });
  it('describes the invite outcome honestly', () => {
    expect(ownerInviteMessage({ email: 'o@a.ng', emailSent: true, setupLinkIncluded: true })).toEqual({ ok: true, text: 'Login email sent to o@a.ng' });
    expect(ownerInviteMessage({ email: 'o@a.ng', emailSent: false, setupLinkIncluded: true })).toEqual({ ok: false, text: 'Could not email o@a.ng — use Resend invite once email is working' });
    expect(ownerInviteMessage({ email: null, emailSent: false, setupLinkIncluded: false, reason: 'no_owner' })).toEqual({ ok: false, text: 'No owner account — add an owner email in Edit tenant' });
  });
});
