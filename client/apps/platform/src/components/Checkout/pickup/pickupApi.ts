/**
 * Inspect & Pay at Pickup — customer API client (contract RESUME §3.2/§3.4).
 * Every call is bounded by `signalWithTimeout` (never `AbortSignal.any`).
 * No payment endpoint is ever called from the storefront.
 */
import { API_URL } from '@/lib/api';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { signalWithTimeout } from '@/lib/abortSignal';
import type { EligibilityItem, EligibilityResult, PickupCode, PickupReservation } from './pickupLogic';

const TIMEOUT_MS = 15_000;
const BASE = `${API_URL}/api/pickup`;

export class PickupApiError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'PickupApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal; publicCall?: boolean } = {}): Promise<T> {
  const parent = init.signal ?? new AbortController().signal;
  const res = await fetchWithAuth(`${BASE}${path}`, {
    method: init.method ?? 'GET',
    headers: { Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: signalWithTimeout(parent, TIMEOUT_MS),
    // Eligibility is public: a 401 there must never bounce checkout to /login.
    ...(init.publicCall ? { skipAuthRefresh: true } : {}),
  });
  let json: { success?: boolean; data?: T; code?: string; message?: string } | null = null;
  try { json = await res.json(); } catch { json = null; }
  if (!res.ok || !json || json.success === false) {
    // 429 from the rate limiter carries code RATE_LIMITED; default it anyway.
    const code = json?.code ?? (res.status === 429 ? 'RATE_LIMITED' : res.status === 404 ? 'NOT_FOUND' : undefined);
    throw new PickupApiError(json?.message || `Request failed (${res.status})`, res.status, code);
  }
  return json.data as T;
}

export const pickupApi = {
  eligibility: (items: EligibilityItem[], signal?: AbortSignal) =>
    request<EligibilityResult>('/eligibility', { method: 'POST', body: { items }, signal, publicCall: true }),
  reserve: (body: { tenantId: string; shopId: string; items: EligibilityItem[] }) =>
    request<PickupReservation>('/reservations', { method: 'POST', body }),
  mine: (signal?: AbortSignal) => request<unknown>('/reservations/mine', { signal }),
  get: (id: string, signal?: AbortSignal) => request<PickupReservation>(`/reservations/${encodeURIComponent(id)}`, { signal }),
  code: (id: string) => request<PickupCode>(`/reservations/${encodeURIComponent(id)}/code`, { method: 'POST' }),
  cancel: (id: string) => request<PickupReservation>(`/reservations/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  acceptRevision: (id: string, revision: number) =>
    request<PickupReservation>(`/reservations/${encodeURIComponent(id)}/revisions/${revision}/accept`, { method: 'POST' }),
  rejectRevision: (id: string, revision: number) =>
    request<PickupReservation>(`/reservations/${encodeURIComponent(id)}/revisions/${revision}/reject`, { method: 'POST' }),
};
