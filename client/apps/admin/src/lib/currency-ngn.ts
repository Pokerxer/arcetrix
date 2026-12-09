/**
 * Fixed-NGN twin of lib/currency.ts, same function names.
 *
 * For money DrinksHarbour settles in NGN through Paystack/Kora, whatever
 * currency the tenant runs Core in: venue table payments, marketplace merchant
 * orders, the WhatsApp order desk, the ad wallet, stored-value wallets and
 * marketplace delivery contracts. Importing from here instead of
 * '@/lib/currency' is the whole switch — see scripts/currency-codemod.cjs.
 */
export const getCurrencyCode = (): string => 'NGN';
export const getCurrencySymbol = (): string => '₦';
export const getCurrencyLocale = (): string => 'en-NG';
export const isBaseCurrency = (code?: string | null): boolean =>
  !code || code.toUpperCase() === 'NGN';
export const displayCurrency = (code?: string | null): string =>
  (code || 'NGN').toUpperCase();
