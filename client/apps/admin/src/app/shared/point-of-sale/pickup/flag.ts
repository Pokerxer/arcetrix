// Feature flag (D2). Off unless the build sets NEXT_PUBLIC_PICKUP_ENABLED=true.
// Read with the literal `process.env.NEXT_PUBLIC_…` so Next inlines it.

export function pickupFlagOn(value: string | undefined | null): boolean {
  return value === 'true';
}

export const PICKUP_ENABLED = pickupFlagOn(
  process.env.NEXT_PUBLIC_PICKUP_ENABLED
);

export const PICKUP_ROUTE = '/point-of-sale/pickup';
