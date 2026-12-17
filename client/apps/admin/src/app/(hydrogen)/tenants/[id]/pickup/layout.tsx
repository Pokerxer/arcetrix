import { notFound } from 'next/navigation';
import { isPickupUiEnabled } from '@/app/shared/pickup-admin/gate';

// Inspect & Pay at Pickup admin routes are dark unless
// NEXT_PUBLIC_PICKUP_ENABLED === 'true' (RESUME-inspect-pay-pickup D2).
export default function TenantPickupLayout({ children }: { children: React.ReactNode }) {
  if (!isPickupUiEnabled(process.env.NEXT_PUBLIC_PICKUP_ENABLED)) notFound();
  return <>{children}</>;
}
