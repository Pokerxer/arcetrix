import AuditLogView from '@/app/shared/pickup-admin/audit-log-view';

export const metadata = { title: 'Pickup audit log' };

// A6 — read-only audit log; optional ?shopId= pre-filters to one branch.
export default async function PickupAuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ shopId?: string | string[] }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const shopId = typeof query.shopId === 'string' ? query.shopId : undefined;
  return <AuditLogView tenantId={id} initialShopId={shopId} />;
}
