import { API_URL } from '@/lib/api';
import { fetchWithAuth } from '@/lib/fetchWithAuth';

const api = `${API_URL}/api/business`;
export const organizationPath = (id: string) => `/organizations/${encodeURIComponent(id)}`;
export const requestPath = (id: string, requestId?: string) => (
  `${organizationPath(id)}/requests${requestId ? `/${encodeURIComponent(requestId)}` : ''}`
);
export const dashboardPath = (id: string) => `/business/dashboard?organization=${encodeURIComponent(id)}`;
export const requestsHref = (id?: string) => id ? `/business/requests?organization=${encodeURIComponent(id)}` : '/business/requests';
export const requestHref = (id: string, requestId: string) => (
  `/business/requests/${encodeURIComponent(requestId)}?organization=${encodeURIComponent(id)}`
);
export const createHref = (id: string) => (
  `/business/requests/create?organization=${encodeURIComponent(id)}`
);

export class BusinessApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export type BusinessPagination = { page: number; limit: number; total: number };
type BusinessResponse<T> = { success: true; data: T; pagination?: BusinessPagination };

export async function businessFetchResponse<T>(path: string, options?: RequestInit): Promise<BusinessResponse<T>> {
  const response = await fetchWithAuth(`${api}${path}`, { cache: 'no-store', ...options });
  const body = await response.json().catch(() => null) as { success?: boolean; data?: T; message?: string } | null;
  if (!response.ok || !body?.success) {
    throw new BusinessApiError(body?.message || 'DrinksHarbour Business is temporarily unavailable. Please try again.', response.status);
  }
  return body as BusinessResponse<T>;
}

export async function businessFetch<T>(path: string, options?: RequestInit): Promise<T> {
  return (await businessFetchResponse<T>(path, options)).data;
}

export function jsonOptions(method: 'POST' | 'PATCH', body: object): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export async function getBusinessFile(path: string) {
  const response = await fetchWithAuth(`${api}${path}`, { cache: 'no-store' });
  if (!response.ok) throw new BusinessApiError('The file could not be downloaded.', response.status);
  return response.blob();
}

export async function downloadBusinessFile(path: string, name: string) {
  const url = URL.createObjectURL(await getBusinessFile(path));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
