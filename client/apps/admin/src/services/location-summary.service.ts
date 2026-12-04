// GET /api/warehouses/locations-summary — per location: POS registers that
// draw stock from it (incl. built-in Retail where it resolves), staff holding
// a warehouse grant there, and on-hand units. Tenant admins/owners only.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export interface LocationRegister {
  shopId: string; // 'retail' or a posSettings.shops _id
  name: string;
  mode: 'retail' | 'wholesale';
}

export interface LocationSummary {
  warehouse: string;
  registers: LocationRegister[];
  staffCount: number;
  units: number;
}

export async function fetchLocationSummary(token: string): Promise<LocationSummary[]> {
  const response = await fetch(`${API_URL}/api/warehouses/locations-summary`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({})) as { data?: LocationSummary[]; message?: string };
  if (!response.ok) throw new Error(body.message || 'Could not load location summary');
  return body.data ?? [];
}
