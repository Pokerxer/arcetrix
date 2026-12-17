// POS pickup API helper. Modelled on `foundationRequest`
// (src/services/market-foundation.service.ts) but the thrown error keeps the
// server's `code`, HTTP `status` and every extra body field (`reasons`, …),
// because the screens branch on them (RESUME §3.4 "Client plumbing").
//
// Auth: the POS cashier token (`usePOSAuth().token`, `protectPOS`). Never the
// admin NextAuth token — pickup writes refuse admin/platform JWTs (D9).
//
// There is deliberately NO mark-paid / record-cash / override call here.
// `paid` is only ever set by server-side settlement after provider verification.

import type {
  DeclineReason,
  PaymentAttempt,
  PaymentChannel,
  PaymentStatus,
  PosReservation,
  QueueResponse,
  QueueTab,
} from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export class PickupApiError extends Error {
  readonly code: string | null;
  readonly status: number;
  /** Every body field other than success/message/code (e.g. `reasons`). */
  readonly details: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code: string | null,
    details: Record<string, unknown>
  ) {
    super(message);
    this.name = 'PickupApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Reason codes the server attached (PRICE_CHECK_FAILED / REVISION_CHECK_FAILED). */
  get reasons(): string[] {
    const r = this.details.reasons;
    return Array.isArray(r)
      ? r.map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
      : [];
  }
}

/** Network failure (offline / server unreachable) — distinct from a server refusal. */
export class PickupNetworkError extends Error {
  constructor() {
    super("Can't reach the server. Check the connection and try again.");
    this.name = 'PickupNetworkError';
  }
}

export type PickupFetch = typeof fetch;

export async function pickupRequest<T>(
  token: string,
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
    shopId?: string;
    fetchImpl?: PickupFetch;
  } = {}
): Promise<T> {
  const { method = 'GET', body, signal, shopId, fetchImpl = fetch } = options;
  const url = new URL(`${API_URL}/api/pos/pickup${path}`);
  // The server scopes to the session's active shop; sending it too lets the
  // server refuse a mismatch rather than guess. It never widens scope.
  if (shopId && !url.searchParams.has('shopId'))
    url.searchParams.set('shopId', shopId);

  let response: Response;
  try {
    response = await fetchImpl(url.toString(), {
      method,
      cache: 'no-store',
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError')
      throw error;
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new PickupNetworkError();
  }

  const payload: unknown = await response.json().catch(() => null);
  const data = (
    payload && typeof payload === 'object' ? payload : {}
  ) as Record<string, unknown>;
  if (!response.ok || data.success === false) {
    const { success: _s, message, code, ...details } = data;
    throw new PickupApiError(
      typeof message === 'string' && message
        ? message
        : 'Request failed. Try again.',
      response.status,
      typeof code === 'string' ? code : null,
      details
    );
  }
  if (!('data' in data) || data.data === undefined) {
    throw new PickupApiError(
      'The response is incomplete. Reload before continuing.',
      response.status,
      null,
      {}
    );
  }
  return data.data as T;
}

type Ctx = { token: string; shopId?: string; signal?: AbortSignal };
const enc = encodeURIComponent;

export const pickupApi = {
  listOrders: ({ token, shopId, signal }: Ctx, tab: QueueTab) =>
    pickupRequest<QueueResponse>(token, `/orders?tab=${enc(tab)}`, {
      shopId,
      signal,
    }),

  getOrder: ({ token, shopId, signal }: Ctx, id: string) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}`, {
      shopId,
      signal,
    }),

  /** Never changes state server-side. */
  lookup: ({ token, shopId, signal }: Ctx, code: string) =>
    pickupRequest<{ reservation: PosReservation }>(token, '/lookup', {
      method: 'POST',
      body: { code },
      shopId,
      signal,
    }).then((r) => r.reservation),

  confirm: ({ token, shopId }: Ctx, id: string) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}/confirm`, {
      method: 'POST',
      body: {},
      shopId,
    }),

  decline: (
    { token, shopId }: Ctx,
    id: string,
    reason: DeclineReason,
    note?: string
  ) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}/decline`, {
      method: 'POST',
      body: note ? { reason, note } : { reason },
      shopId,
    }),

  /** Reduce-only. Returns the reservation carrying `pendingRevision`. */
  proposeRevision: (
    { token, shopId }: Ctx,
    id: string,
    lines: { lineId: string; quantity: number }[]
  ) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}/revisions`, {
      method: 'POST',
      body: { lines },
      shopId,
    }),

  createPaymentLink: (
    { token, shopId }: Ctx,
    id: string,
    channel: PaymentChannel = 'qr'
  ) =>
    pickupRequest<{ attempt: PaymentAttempt }>(
      token,
      `/orders/${enc(id)}/payment-link`,
      {
        method: 'POST',
        body: { channel },
        shopId,
      }
    ).then((r) => r.attempt),

  paymentStatus: ({ token, shopId, signal }: Ctx, id: string) =>
    pickupRequest<PaymentStatus>(token, `/orders/${enc(id)}/payment-status`, {
      shopId,
      signal,
    }),

  /** Server accepts only from `paid` / `paid_uncollected`. */
  handover: ({ token, shopId }: Ctx, id: string) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}/handover`, {
      method: 'POST',
      body: {},
      shopId,
    }),

  /** Server accepts only from `handed_over`. */
  collect: ({ token, shopId }: Ctx, id: string) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}/collect`, {
      method: 'POST',
      body: {},
      shopId,
    }),

  /** Unpaid only; free. */
  cancel: ({ token, shopId }: Ctx, id: string, reason: string) =>
    pickupRequest<PosReservation>(token, `/orders/${enc(id)}/cancel`, {
      method: 'POST',
      body: { reason },
      shopId,
    }),
};
