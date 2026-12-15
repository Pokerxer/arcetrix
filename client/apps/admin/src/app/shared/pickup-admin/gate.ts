// Feature flag + role gate for pickup admin screens.
// `process.env.NEXT_PUBLIC_PICKUP_ENABLED` must be written literally so Next.js
// inlines it into client bundles. Off unless the value is exactly 'true'.

export function isPickupUiEnabled(
  value: string | undefined = process.env.NEXT_PUBLIC_PICKUP_ENABLED
): boolean {
  return value === 'true';
}

export const PICKUP_ADMIN_ROLES = ['super_admin', 'admin'] as const;

export function isPickupAdminRole(role: string | null | undefined): boolean {
  return (
    typeof role === 'string' &&
    (PICKUP_ADMIN_ROLES as readonly string[]).includes(role)
  );
}

export const REASON_MAX_LENGTH = 500;

/** Every admin write needs a reason: non-empty after trim, ≤500 chars. Returns an error or null. */
export function validateReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (!trimmed) return 'Enter a reason — it is saved in the audit log.';
  if (trimmed.length > REASON_MAX_LENGTH)
    return `Keep the reason under ${REASON_MAX_LENGTH} characters.`;
  return null;
}
