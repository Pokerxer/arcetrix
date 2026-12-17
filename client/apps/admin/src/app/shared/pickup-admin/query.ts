// Path + query-string builders for /api/admin/pickup. Pure, so every
// encoding/omission rule is unit-tested. Paths are relative to `/api`.
import type { EligibilityFilter, ReconciliationStatus } from './types';

const BASE = '/admin/pickup';
const seg = (value: string) => encodeURIComponent(value);

function queryString(
  params: Record<string, string | number | boolean | null | undefined>
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      value === false
    )
      continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const pickupPaths = {
  config: () => `${BASE}/config`,
  tenant: (tenantId: string) => `${BASE}/tenants/${seg(tenantId)}`,
  vendor: (tenantId: string) => `${BASE}/tenants/${seg(tenantId)}/vendor`,
  branch: (tenantId: string, shopId: string) =>
    `${BASE}/tenants/${seg(tenantId)}/branches/${seg(shopId)}`,
  verifyAddress: (tenantId: string, shopId: string) =>
    `${pickupPaths.branch(tenantId, shopId)}/verify-address`,
  enableBranch: (tenantId: string, shopId: string) =>
    `${pickupPaths.branch(tenantId, shopId)}/enable`,
  disableBranch: (tenantId: string, shopId: string) =>
    `${pickupPaths.branch(tenantId, shopId)}/disable`,
  variants: (tenantId: string, shopId: string, query: VariantQuery = {}) =>
    `${pickupPaths.branch(tenantId, shopId)}/variants${buildVariantQuery(query)}`,
  variant: (tenantId: string, shopId: string, variantKey: string) =>
    `${pickupPaths.branch(tenantId, shopId)}/variants/${seg(variantKey)}`,
  approval: (tenantId: string, shopId: string, variantKey: string) =>
    `${pickupPaths.variant(tenantId, shopId, variantKey)}/approval`,
  pricing: (tenantId: string, shopId: string, variantKey: string) =>
    `${pickupPaths.variant(tenantId, shopId, variantKey)}/pricing`,
  pricingPreview: (tenantId: string, shopId: string, variantKey: string) =>
    `${pickupPaths.variant(tenantId, shopId, variantKey)}/pricing/preview`,
  shelf: (tenantId: string, shopId: string, variantKey: string) =>
    `${pickupPaths.variant(tenantId, shopId, variantKey)}/shelf`,
  audit: (tenantId: string, query: AuditQuery = {}) =>
    `${BASE}/tenants/${seg(tenantId)}/audit${buildAuditQuery(query)}`,
  reconciliation: (query: ReconciliationQuery = {}) =>
    `${BASE}/reconciliation${buildReconciliationQuery(query)}`,
};

export interface VariantQuery {
  q?: string;
  eligibility?: EligibilityFilter;
  page?: number;
  limit?: number;
}

export function buildVariantQuery(query: VariantQuery): string {
  return queryString({
    q: query.q?.trim(),
    eligibility:
      query.eligibility && query.eligibility !== 'all'
        ? query.eligibility
        : undefined,
    page: query.page && query.page > 1 ? Math.floor(query.page) : undefined,
    limit: query.limit,
  });
}

export interface AuditQuery {
  limit?: number;
  before?: string | null;
  shopId?: string;
  action?: string;
}

export function buildAuditQuery(query: AuditQuery): string {
  return queryString({
    limit: query.limit ?? 50,
    before: query.before,
    shopId: query.shopId,
    action: query.action,
  });
}

export interface ReconciliationQuery {
  q?: string;
  tenantId?: string;
  shopId?: string;
  from?: string;
  to?: string;
  status?: ReconciliationStatus | '';
  exceptionsOnly?: boolean;
  page?: number;
  limit?: number;
}

export function buildReconciliationQuery(query: ReconciliationQuery): string {
  return queryString({
    q: query.q?.trim(),
    tenantId: query.tenantId?.trim(),
    shopId: query.shopId?.trim(),
    from: query.from,
    to: query.to,
    status: query.status,
    exceptionsOnly: query.exceptionsOnly ? 'true' : undefined,
    page: query.page && query.page > 1 ? Math.floor(query.page) : undefined,
    limit: query.limit,
  });
}

/** `from` must not be after `to` (both `YYYY-MM-DD`). Returns an error message or null. */
export function validateDateRange(from: string, to: string): string | null {
  if (from && to && from > to)
    return 'The start date must be on or before the end date.';
  return null;
}

/** In-app admin routes for these screens (kept beside the API paths). */
export const pickupRoutes = {
  tenant: (tenantId: string) => `/tenants/${seg(tenantId)}/pickup`,
  branchVariants: (tenantId: string, shopId: string) =>
    `/tenants/${seg(tenantId)}/pickup/branches/${seg(shopId)}`,
  audit: (tenantId: string, shopId?: string) =>
    `/tenants/${seg(tenantId)}/pickup/audit${queryString({ shopId })}`,
  reconciliation: '/platform-ops/pickup-reconciliation',
};
