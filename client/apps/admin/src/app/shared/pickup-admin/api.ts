// Platform-admin pickup API client. Modelled on `foundationRequest`
// (src/services/market-foundation.service.ts) but thrown errors are
// PickupApiError carrying `code`, `status` and every extra body field.
// Token = `useSession().user.token`. No mark-paid call exists, by design.
import type { BranchPatch } from './branch-form';
import { parsePickupError, PickupApiError } from './errors';
import {
  pickupPaths,
  type AuditQuery,
  type ReconciliationQuery,
  type VariantQuery,
} from './query';
import type {
  ApprovalStatus,
  AuditPage,
  DisableResult,
  PricingPreview,
  PickupBranch,
  PricingTerms,
  ReconciliationPage,
  ShelfSource,
  TenantPickupOverview,
  VariantPage,
  VariantRow,
} from './types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export async function pickupAdminRequest<T>(
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PUT' = 'GET',
  body?: unknown,
  signal?: AbortSignal
): Promise<T> {
  if (!token)
    throw new PickupApiError('Sign in to continue.', 'NO_SESSION', 401);
  const response = await fetch(`${API_URL}/api${path}`, {
    method,
    cache: 'no-store',
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw parsePickupError(response.status, payload);
  const data =
    payload && typeof payload === 'object'
      ? (payload as Record<string, unknown>)
      : {};
  if (!('data' in data) || data.data === undefined)
    throw new PickupApiError(
      'The response is incomplete. Reload before continuing.',
      'INCOMPLETE_RESPONSE',
      response.status
    );
  return data.data as T;
}

type Reasoned = { reason: string };

export const pickupAdminApi = {
  overview: (token: string, tenantId: string, signal?: AbortSignal) =>
    pickupAdminRequest<TenantPickupOverview>(
      token,
      pickupPaths.tenant(tenantId),
      'GET',
      undefined,
      signal
    ),
  setVendor: (
    token: string,
    tenantId: string,
    body: { enabled: boolean } & Reasoned
  ) =>
    pickupAdminRequest<TenantPickupOverview>(token, pickupPaths.vendor(tenantId),
      'PUT',
      body
    ),
  updateBranch: (
    token: string,
    tenantId: string,
    shopId: string,
    body: BranchPatch & Reasoned
  ) =>
    pickupAdminRequest<PickupBranch>(token, pickupPaths.branch(tenantId, shopId),
      'PUT',
      body
    ),
  verifyAddress: (
    token: string,
    tenantId: string,
    shopId: string,
    body: Reasoned
  ) =>
    pickupAdminRequest<PickupBranch>(token, pickupPaths.verifyAddress(tenantId, shopId),
      'POST',
      body
    ),
  enableBranch: (
    token: string,
    tenantId: string,
    shopId: string,
    body: Reasoned
  ) =>
    pickupAdminRequest<PickupBranch>(token, pickupPaths.enableBranch(tenantId, shopId),
      'POST',
      body
    ),
  disableBranch: (
    token: string,
    tenantId: string,
    shopId: string,
    body: Reasoned
  ) =>
    pickupAdminRequest<DisableResult>(
      token,
      pickupPaths.disableBranch(tenantId, shopId),
      'POST',
      body
    ),
  variants: (
    token: string,
    tenantId: string,
    shopId: string,
    query: VariantQuery,
    signal?: AbortSignal
  ) =>
    pickupAdminRequest<VariantPage>(
      token,
      pickupPaths.variants(tenantId, shopId, query),
      'GET',
      undefined,
      signal
    ),
  setApproval: (
    token: string,
    tenantId: string,
    shopId: string,
    variantKey: string,
    body: { status: ApprovalStatus } & Reasoned
  ) =>
    pickupAdminRequest<VariantRow>(token, pickupPaths.approval(tenantId, shopId, variantKey),
      'PUT',
      body
    ),
  previewPricing: (
    token: string,
    tenantId: string,
    shopId: string,
    variantKey: string,
    terms: PricingTerms,
    signal?: AbortSignal
  ) =>
    pickupAdminRequest<PricingPreview>(
      token,
      pickupPaths.pricingPreview(tenantId, shopId, variantKey),
      'POST',
      terms,
      signal
    ),
  savePricing: (
    token: string,
    tenantId: string,
    shopId: string,
    variantKey: string,
    body: PricingTerms & { vendorAcceptedAt: string } & Reasoned
  ) =>
    pickupAdminRequest<VariantRow>(
      token,
      pickupPaths.pricing(tenantId, shopId, variantKey),
      'PUT',
      body
    ),
  saveShelf: (
    token: string,
    tenantId: string,
    shopId: string,
    variantKey: string,
    body: {
      priceMinor: number;
      source: ShelfSource;
      promoMinor?: number;
      promoEndsAt?: string;
    } & Reasoned
  ) =>
    pickupAdminRequest<VariantRow>(token, pickupPaths.shelf(tenantId, shopId, variantKey),
      'PUT',
      body
    ),
  audit: (
    token: string,
    tenantId: string,
    query: AuditQuery,
    signal?: AbortSignal
  ) =>
    pickupAdminRequest<AuditPage>(
      token,
      pickupPaths.audit(tenantId, query),
      'GET',
      undefined,
      signal
    ),
  reconciliation: (
    token: string,
    query: ReconciliationQuery,
    signal?: AbortSignal
  ) =>
    pickupAdminRequest<ReconciliationPage>(
      token,
      pickupPaths.reconciliation(query),
      'GET',
      undefined,
      signal
    ),
};
