/**
 * Current naira → US dollar rate, server-side only.
 *
 * Source: open.er-api.com (free, no key). Only the currency pair is requested; no visitor
 * or business data is sent. Next caches the response for an hour, so pages that show
 * prices rebuild hourly (ISR). Any failure returns null and the site falls back to naira.
 * Formatting lives in src/lib/price.ts.
 */
import type { Fx } from "./price";

const RATE_URL = "https://open.er-api.com/v6/latest/NGN";
export const FX_REVALIDATE_SECONDS = 3600;

export async function getFx(): Promise<Fx | null> {
  try {
    const res = await fetch(RATE_URL, {
      next: { revalidate: FX_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: string; rates?: { USD?: unknown }; time_last_update_unix?: unknown };
    const usdPerNgn = body.rates?.USD;
    // Sanity band: reject a missing, zero or absurd rate rather than publish it.
    if (body.result !== "success" || typeof usdPerNgn !== "number" || !(usdPerNgn > 0.00001 && usdPerNgn < 0.1)) return null;
    const when = typeof body.time_last_update_unix === "number" ? new Date(body.time_last_update_unix * 1000) : new Date();
    const updated = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }).format(when);
    return { usdPerNgn, updated };
  } catch {
    return null;
  }
}
