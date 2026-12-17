/**
 * Tenant currency (Settings → General). Server: controllers/tenantCurrency.controller.js.
 * Tenant scope comes from the token; the slug header only matches subdomain logins.
 */
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export interface TenantCurrencyResult {
  currency: string;
  symbol: string;
}

async function call(token: string, slug: string | null | undefined, body?: { currency: string }) {
  const response = await fetch(`${API}/api/tenants/currency`, {
    method: body ? 'PUT' : 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(slug ? { 'x-tenant-slug': slug } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = (await response.json().catch(() => ({}))) as {
    message?: string;
    data?: TenantCurrencyResult;
  };
  if (!response.ok || !result.data) throw new Error(result.message || 'Unable to load the currency');
  return result.data;
}

export const getTenantCurrency = (token: string, slug?: string | null) => call(token, slug);
export const saveTenantCurrency = (token: string, currency: string, slug?: string | null) =>
  call(token, slug, { currency });
