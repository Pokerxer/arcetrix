import { notFound } from 'next/navigation';
import PickupReservationList from '@/components/Checkout/pickup/PickupReservationList';
import { isPickupEnabled } from '@/components/Checkout/pickup/pickupLogic';

// Inspect & Pay at Pickup — flag off (default) → 404.
export default function PickupReservationsPage() {
  if (!isPickupEnabled()) notFound();
  return <PickupReservationList />;
}
