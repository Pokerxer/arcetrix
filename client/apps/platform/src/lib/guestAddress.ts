/**
 * Guest checkout address draft — localStorage persistence.
 *
 * A returning guest used to re-type the whole delivery address on every
 * visit. The first entry is saved as they type (address, area, contact) and
 * restored the next time they reach checkout, so the form arrives prefilled
 * instead of blank. The data never leaves the customer's own browser — it is
 * the same localStorage the checkout already uses for `customerEmail` and
 * pending payments — and signed-in customers are covered by their saved
 * addresses on the server instead.
 */

export interface GuestAddressDraft {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  lga: string;
  state: string;
  zipCode: string;
  country: string;
  /** Map pin from the last address pick, so the map restores too. */
  coordinates: { lat: number; lon: number } | null;
  updatedAt: number;
}

const KEY = 'dh_guest_checkout_v1';

export function loadGuestAddressDraft(): GuestAddressDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestAddressDraft>;
    if (typeof parsed !== 'object' || parsed === null) return null;
    return {
      firstName: typeof parsed.firstName === 'string' ? parsed.firstName : '',
      lastName:  typeof parsed.lastName  === 'string' ? parsed.lastName  : '',
      email:     typeof parsed.email     === 'string' ? parsed.email     : '',
      phone:     typeof parsed.phone     === 'string' ? parsed.phone     : '',
      address:   typeof parsed.address   === 'string' ? parsed.address   : '',
      lga:       typeof parsed.lga       === 'string' ? parsed.lga       : '',
      state:     typeof parsed.state     === 'string' ? parsed.state     : '',
      zipCode:   typeof parsed.zipCode   === 'string' ? parsed.zipCode   : '',
      country:   typeof parsed.country   === 'string' ? parsed.country   : 'Nigeria',
      coordinates:
        parsed.coordinates && typeof parsed.coordinates.lat === 'number' && typeof parsed.coordinates.lon === 'number'
          ? { lat: parsed.coordinates.lat, lon: parsed.coordinates.lon }
          : null,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    // Storage disabled or corrupt — a blank form is the safe fallback.
    return null;
  }
}

export function saveGuestAddressDraft(
  draft: Omit<GuestAddressDraft, 'updatedAt'>,
): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...draft, updatedAt: Date.now() }));
  } catch {
    // Private mode / quota — prefill is a nicety, never a requirement.
  }
}
