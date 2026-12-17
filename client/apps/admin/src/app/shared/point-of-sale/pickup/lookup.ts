// Scan / backup-code input rules (P3).
//
// Camera scanners (html5-qrcode) call back once per DECODED FRAME, so a code
// held in front of the lens arrives ~10×/s. Wedge scanners can double-fire too.
// The gate below lets exactly one lookup run at a time and drops a repeat of
// the same code for a short window after it finished.

export const QR_PREFIX = 'dhr1.';
export const LOOKUP_REPEAT_WINDOW_MS = 3000;

/**
 * Canonical form sent to `POST /lookup`.
 * - Reservation QR payload `dhr1.<token>`: whitespace trimmed, token case kept.
 * - Backup code: case-insensitive, with or without dash/spaces → `XXXX-XXXX`.
 * - Anything else (e.g. a payment URL) is passed through trimmed so the server
 *   can answer `PAYMENT_QR_SCANNED` / `PICKUP_CODE_NOT_RECOGNISED`.
 */
export function normaliseCode(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.toLowerCase().startsWith(QR_PREFIX))
    return QR_PREFIX + trimmed.slice(QR_PREFIX.length);
  const compact = trimmed.replace(/[\s-]+/g, '').toUpperCase();
  if (/^[A-Z0-9]{8}$/.test(compact))
    return `${compact.slice(0, 4)}-${compact.slice(4)}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return compact;
}

export function isQrPayload(code: string): boolean {
  return code.toLowerCase().startsWith(QR_PREFIX);
}

/** Too short to be anything — don't spend a (rate-limited) lookup on it. */
export function isLookupCandidate(raw: string): boolean {
  return normaliseCode(raw).length >= 4;
}

export type LookupGate = {
  /** True if a lookup for `code` may start now; marks it in flight. */
  tryBegin: (code: string, now: number) => boolean;
  /** Call when the lookup settled (success or failure). */
  end: (now: number) => void;
  /** Forget the last code (e.g. "Scan again" pressed). */
  reset: () => void;
  readonly inFlight: boolean;
};

export function createLookupGate(
  windowMs = LOOKUP_REPEAT_WINDOW_MS
): LookupGate {
  let inFlight = false;
  let lastCode: string | null = null;
  let lastAt = -Infinity;
  return {
    tryBegin(code, now) {
      if (inFlight) return false;
      if (code === lastCode && now - lastAt < windowMs) return false;
      inFlight = true;
      lastCode = code;
      lastAt = now;
      return true;
    },
    end(now) {
      inFlight = false;
      lastAt = now;
    },
    reset() {
      lastCode = null;
      lastAt = -Infinity;
    },
    get inFlight() {
      return inFlight;
    },
  };
}
