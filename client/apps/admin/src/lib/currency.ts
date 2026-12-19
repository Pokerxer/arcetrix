/**
 * Tenant currency — the ONE place Core decides which currency money is shown in.
 *
 * The tenant picks its currency in Settings → General (stored as
 * `Tenant.defaultCurrency`). `TenantProvider` calls `setActiveCurrency` during
 * render, before any child renders, so every formatter below — and every
 * component that calls them — reads the tenant's currency. It is a module-level
 * value rather than React context on purpose: hundreds of plain helper
 * functions (CSV exports, PDF builders, chart axis labels) format money outside
 * any component and cannot call a hook.
 *
 * Amounts are NEVER converted. Choosing a currency says "my amounts are in
 * this currency"; it relabels, it does not re-price.
 *
 * Exceptions that stay NGN on purpose: Arcetrix's own subscription billing
 * (`app/shared/erm/`, Korapay charges NGN), the price-checker kiosk (each list
 * carries its own currency), and the super-admin tenant forms.
 *
 * Mirror of `server/constants/currencies.js` — keep the two lists in step.
 */

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  /** Locale whose Intl output reads naturally for this currency. */
  locale: string;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyInfo[] = [
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', locale: 'en-NG' },
  { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US' },
  { code: 'EUR', name: 'Euro', symbol: '€', locale: 'en-IE' },
  { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', locale: 'de-CH' },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: 'GH₵', locale: 'en-GH' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', locale: 'en-KE' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', locale: 'en-ZA' },
  {
    code: 'XOF',
    name: 'West African CFA Franc',
    symbol: 'CFA',
    locale: 'fr-SN',
  },
  {
    code: 'XAF',
    name: 'Central African CFA Franc',
    symbol: 'FCFA',
    locale: 'fr-CM',
  },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', locale: 'en-EG' },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD', locale: 'fr-MA' },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'FRw', locale: 'en-RW' },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh', locale: 'en-UG' },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh', locale: 'en-TZ' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', locale: 'en-CA' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', locale: 'en-AU' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', locale: 'en-AE' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', locale: 'en-IN' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', locale: 'zh-CN' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', locale: 'ja-JP' },
] as const;

export const SUPPORTED_CURRENCY_CODES: readonly string[] =
  SUPPORTED_CURRENCIES.map((c) => c.code);

export const DEFAULT_CURRENCY = 'NGN';
const STORAGE_KEY = 'core.currency';

const BY_CODE = new Map(SUPPORTED_CURRENCIES.map((c) => [c.code, c]));

export function isSupportedCurrency(code: unknown): code is string {
  return typeof code === 'string' && BY_CODE.has(code.toUpperCase());
}

/** Info for a code; unknown codes get a code-as-symbol entry, never a throw. */
export function currencyInfo(code?: string | null): CurrencyInfo {
  const upper = (code || DEFAULT_CURRENCY).toUpperCase();
  return (
    BY_CODE.get(upper) ?? {
      code: upper,
      name: upper,
      symbol: upper,
      locale: 'en-NG',
    }
  );
}

// Seeded from the last tenant this browser saw, so module-level constants that
// format money at import time (before TenantProvider renders) already agree.
function initialCode(): string {
  if (typeof window === 'undefined') return DEFAULT_CURRENCY;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isSupportedCurrency(stored)
      ? stored.toUpperCase()
      : DEFAULT_CURRENCY;
  } catch {
    return DEFAULT_CURRENCY;
  }
}

let active: CurrencyInfo = currencyInfo(initialCode());

/** Called by TenantProvider. Unknown/empty codes fall back to NGN. */
export function setActiveCurrency(code?: string | null): void {
  const next = currencyInfo(
    isSupportedCurrency(code) ? code : DEFAULT_CURRENCY
  );
  active = next;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, next.code);
    } catch {
      /* private mode — the in-memory value still applies */
    }
  }
}

/** The tenant's currency code, e.g. "NGN". */
export function getCurrencyCode(): string {
  return active.code;
}

/** The tenant's currency symbol, e.g. "₦". */
export function getCurrencySymbol(): string {
  return active.symbol;
}

/** Locale to pair with the tenant currency in Intl calls. */
export function getCurrencyLocale(): string {
  return active.locale;
}

export function getActiveCurrency(): CurrencyInfo {
  return active;
}

/** Symbol for any code; base-currency codes (incl. legacy NGN) get the tenant's. */
export function symbolFor(code?: string | null): string {
  return currencyInfo(displayCurrency(code)).symbol;
}

/**
 * Format an amount in the tenant currency (or `currency` when given).
 * Defaults: symbol prefix, 2 decimals, thousands separators.
 */
export function formatMoney(
  amount: number | string | null | undefined,
  opts: {
    currency?: string | null;
    decimals?: number;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    compact?: boolean;
  } = {}
): string {
  const info = opts.currency ? currencyInfo(opts.currency) : active;
  const n = Number(amount);
  const value = Number.isFinite(n) ? n : 0;
  const min = opts.minimumFractionDigits ?? opts.decimals ?? 2;
  const max = opts.maximumFractionDigits ?? opts.decimals ?? Math.max(min, 2);
  const body = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: min,
    maximumFractionDigits: max,
    ...(opts.compact ? { notation: 'compact' as const } : {}),
  });
  return `${value < 0 ? '-' : ''}${info.symbol}${body}`;
}

/**
 * Is `code` the tenant's base currency? Empty and legacy 'NGN' stamps count as
 * base: switching currency relabels and never converts, so records written
 * before the switch (stamped NGN by the old schema default) are base amounts.
 */
export function isBaseCurrency(code?: string | null): boolean {
  if (!code) return true;
  const upper = code.toUpperCase();
  return upper === active.code || upper === DEFAULT_CURRENCY;
}

/**
 * The code to DISPLAY a record's currency in: base-currency stamps (empty or
 * legacy NGN) become the tenant's code; real foreign codes stay as they are.
 */
export function displayCurrency(code?: string | null): string {
  return isBaseCurrency(code) ? active.code : String(code).toUpperCase();
}
