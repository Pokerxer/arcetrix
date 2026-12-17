// Error type + parsing for the pickup admin API. Keeps `code`, HTTP `status`
// and every extra body field (e.g. `checks` on 409 BRANCH_CHECKS_FAILED,
// `reasons` on preview/pricing failures) so screens can render them inline.
import type { BranchCheck } from './types';

export class PickupApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;
  constructor(
    message: string,
    code: string,
    status: number,
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = 'PickupApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
  get checks(): BranchCheck[] | null {
    return Array.isArray(this.details.checks)
      ? (this.details.checks as BranchCheck[])
      : null;
  }
  get reasons(): string[] | null {
    return Array.isArray(this.details.reasons)
      ? (this.details.reasons as unknown[]).filter(
          (reason): reason is string => typeof reason === 'string'
        )
      : null;
  }
}

const FALLBACK_BY_STATUS: Record<number, string> = {
  400: 'The request was rejected. Check the form and try again.',
  401: 'Your session has expired. Sign in again.',
  403: 'Platform admin access is required.',
  404: 'Not found — pickup may be turned off on the server.',
  409: 'This changed while you were working. Reload and try again.',
  422: 'The server could not accept these values.',
  503: 'The pickup service is unavailable right now.',
};

/** Turn a non-OK response (status + parsed JSON body or null) into a PickupApiError. */
export function parsePickupError(
  status: number,
  payload: unknown
): PickupApiError {
  const body =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  const code =
    typeof body.code === 'string' && body.code ? body.code : `HTTP_${status}`;
  const serverMessage =
    typeof body.message === 'string' && body.message.trim()
      ? body.message.trim()
      : '';
  const message =
    serverMessage ||
    FALLBACK_BY_STATUS[status] ||
    (status >= 500
      ? 'Server error. Nothing was changed — try again.'
      : 'Request failed.');
  const details: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (key !== 'success' && key !== 'code' && key !== 'message')
      details[key] = value;
  }
  // Some handlers nest extras under `data` / `details`; lift known arrays.
  for (const nest of ['data', 'details']) {
    const inner = body[nest];
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      for (const key of ['checks', 'reasons']) {
        const value = (inner as Record<string, unknown>)[key];
        if (details[key] === undefined && value !== undefined)
          details[key] = value;
      }
    }
  }
  return new PickupApiError(message, code, status, details);
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

/** Fixed copy per server error code (server/services/pickup/admin.js). */
const CODE_MESSAGES: Record<string, string> = {
  REASON_REQUIRED: 'A reason is required (up to 500 characters).',
  BRANCH_CHECKS_FAILED: 'The branch cannot be enabled until every check passes.',
  PRICING_REQUIRED: "Set pricing terms with the vendor's acceptance before approving this variant.",
  VENDOR_ACCEPTANCE_REQUIRED: "Confirm the vendor's acceptance of these terms before saving.",
  ADDRESS_MISSING: 'Save the pickup address (street, city and state) before verifying it.',
  TENANT_NOT_FOUND: 'This vendor was not found.',
  BRANCH_NOT_FOUND: "This branch was not found. It may have been removed from the vendor's POS shops.",
  VARIANT_NOT_FOUND: 'This product variant was not found for this vendor and branch.',
};

/** Codes whose server message is the useful detail; shown after a short prefix. */
const CODE_PREFIXES: Record<string, string> = {
  INVALID_PRICING: 'Pricing terms are invalid',
  INVALID_CONFIG: 'Pickup settings are invalid',
  VALIDATION_ERROR: 'Check the form',
};

/** One sentence for a toast/alert. */
export function describePickupError(
  error: unknown,
  fallback = 'Something went wrong. Nothing was changed.'
): string {
  if (error instanceof PickupApiError) {
    const fixed = CODE_MESSAGES[error.code];
    if (fixed) return fixed;
    const prefix = CODE_PREFIXES[error.code];
    if (prefix) return `${prefix}: ${error.message}`;
    return error.message;
  }
  if (error instanceof TypeError)
    return 'Could not reach the server. Check your connection — nothing was changed.';
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
