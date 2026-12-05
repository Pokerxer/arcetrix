export const getApiUrl = (): string => {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'http://localhost:5001';
};

export const API_URL = getApiUrl();

// ── Public pre-checkout delivery estimate ────────────────────────────────────
// POST /api/shipping/estimate — no auth (guests quote too). Returns weight-
// based interstate pricing with two first-class option types: doorstep
// (carrier waybill) and pickup (collection point / park pickup).
export interface DeliveryEstimateItem {
  subProductId: string;
  sizeId?: string | null;
  quantity: number;
}

export interface DeliveryEstimateDestination {
  state: string;
  lga?: string;
}

export interface DeliveryEstimateOption {
  type: 'doorstep' | 'pickup';
  label: string;
  currency: string;
  fee: number;
  daysMin: number;
  daysMax: number;
  eta: string;
  points?: { name: string }[];
}

export interface DeliveryEstimate {
  currency: string;
  destination: { state: string; lga?: string };
  weightKg: number;
  parcels: number;
  isFree: boolean;
  sameStateFulfilled: boolean;
  freeDeliveryThreshold: number;
  options: DeliveryEstimateOption[];
  fulfilledBy: { name: string; slug: string; state: string; items: string; weightKg: number }[];
}

export async function fetchDeliveryEstimate(
  items: DeliveryEstimateItem[],
  destination: DeliveryEstimateDestination,
  signal?: AbortSignal,
): Promise<DeliveryEstimate | null> {
  try {
    const res = await fetch(`${API_URL}/api/shipping/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ items, destination }),
      signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const payload = await res.json();
    return payload?.success ? (payload.data as DeliveryEstimate) : null;
  } catch {
    return null;
  }
}
