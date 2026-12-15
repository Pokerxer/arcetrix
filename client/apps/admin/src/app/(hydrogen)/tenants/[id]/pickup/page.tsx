import VendorPickupView from '@/app/shared/pickup-admin/vendor-pickup-view';

export const metadata = { title: 'Inspect & Pay at Pickup' };

// A1 (+ A2 branch drawer, A5 disable dialogs).
export default async function TenantPickupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VendorPickupView tenantId={id} />;
}
