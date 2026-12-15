import { notFound } from 'next/navigation';
import { metaObject } from '@/config/site.config';
import { PICKUP_ENABLED } from '@/app/shared/point-of-sale/pickup/flag';
import PickupPage from '@/app/shared/point-of-sale/pickup/pickup-page';

export const metadata = { ...metaObject('POS - Pickup Orders') };

// Inspect & Pay at Pickup (P1–P8). Off by default: the route 404s unless the
// build sets NEXT_PUBLIC_PICKUP_ENABLED=true. The server also 404s every pickup
// route unless PICKUP_FEATURE_ENABLED=true.
export default function POSPickupPage() {
  if (!PICKUP_ENABLED) notFound();
  return <PickupPage />;
}
