import VariantApprovalsView from '@/app/shared/pickup-admin/variant-approvals-view';

export const metadata = { title: 'Pickup variant approvals' };

// A3 (+ A4 pricing drawer).
export default async function PickupBranchVariantsPage({
  params,
}: {
  params: Promise<{ id: string; shopId: string }>;
}) {
  const { id, shopId } = await params;
  return <VariantApprovalsView tenantId={id} shopId={shopId} />;
}
