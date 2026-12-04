// Pure helpers for the small extras on product cards (taste tags and the
// same-day delivery hint). Kept free of React so node --test can cover them.

/** The first `max` flavour notes from `flavorProfile`, as readable labels. */
export function tasteTags(flavorProfile: unknown, max = 2): string[] {
  if (!Array.isArray(flavorProfile)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of flavorProfile) {
    if (typeof raw !== 'string') continue;
    const words = raw.replace(/[_-]+/g, ' ').trim().toLowerCase();
    if (!words || seen.has(words)) continue;
    seen.add(words);
    tags.push(words.charAt(0).toUpperCase() + words.slice(1));
    if (tags.length >= max) break;
  }
  return tags;
}

// Generous box around the Federal Capital Territory. Only used to HIDE the
// hint for shoppers who picked a location clearly elsewhere in Nigeria.
const FCT_BOUNDS = { minLat: 8.35, maxLat: 9.45, minLon: 6.75, maxLon: 7.65 };

function inFct(location: { lat: number; lon: number }): boolean {
  return location.lat >= FCT_BOUNDS.minLat && location.lat <= FCT_BOUNDS.maxLat
    && location.lon >= FCT_BOUNDS.minLon && location.lon <= FCT_BOUNDS.maxLon;
}

/** Hour of day in Lagos (Africa/Lagos is UTC+1 all year, no DST). */
function lagosHour(now: Date): number {
  return (now.getUTCHours() + 1) % 24;
}

/**
 * Mirrors ABUJA_DELIVERY_ELIGIBILITY in lib/deliveryCopy.ts: same-day delivery
 * is for eligible FCT addresses on orders placed before noon, subject to stock.
 * An unknown location still shows the hint, because the copy names Abuja.
 */
export function sameDayDeliveryOpen({ now, inStock, location }: {
  now: Date;
  inStock: boolean;
  location: { lat: number; lon: number } | null;
}): boolean {
  if (!inStock) return false;
  if (lagosHour(now) >= 12) return false;
  if (location && !inFct(location)) return false;
  return true;
}
