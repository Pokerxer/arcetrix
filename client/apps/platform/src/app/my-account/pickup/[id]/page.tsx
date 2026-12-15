import { notFound } from 'next/navigation';
import PickupReservationView from '@/components/Checkout/pickup/PickupReservationView';
import { isPickupEnabled } from '@/components/Checkout/pickup/pickupLogic';

// Inspect & Pay at Pickup — flag off (default) → 404.
export default async function PickupReservationPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isPickupEnabled()) notFound();
  const { id } = await params;
  return <PickupReservationView id={id} />;
}
