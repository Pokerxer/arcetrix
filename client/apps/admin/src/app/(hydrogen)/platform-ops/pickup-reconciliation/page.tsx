import { notFound } from 'next/navigation';
import { isPickupUiEnabled } from '@/app/shared/pickup-admin/gate';
import ReconciliationView from '@/app/shared/pickup-admin/reconciliation-view';

export const metadata = { title: 'Pickup reconciliation' };

// F1 — dark unless NEXT_PUBLIC_PICKUP_ENABLED === 'true'; platform roles only.
export default function PickupReconciliationPage() {
  if (!isPickupUiEnabled(process.env.NEXT_PUBLIC_PICKUP_ENABLED)) notFound();
  return <ReconciliationView />;
}
