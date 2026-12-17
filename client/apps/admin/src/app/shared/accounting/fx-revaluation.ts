import type { Account, FxRevaluationResult } from '@/services/accounting.service';

// Currency bank accounts the Core creates for website receipts in a foreign currency
// (server services/accounting.orderFx.js CURRENCY_BANK). Only these can be revalued.
const CURRENCY_BANK: Record<string, string> = { '1110': 'USD', '1120': 'GHS', '1130': 'ZAR', '1140': 'KES' };

export interface CurrencyBank {
  code: string;
  currency: string;
  name: string;
}

/** The tenant's currency bank accounts (e.g. 1110 Bank (USD)), in code order. */
export function currencyBanks(accounts: Account[]): CurrencyBank[] {
  return accounts
    .filter((a) => CURRENCY_BANK[a.code] && a.name === `Bank (${CURRENCY_BANK[a.code]})`)
    .map((a) => ({ code: a.code, currency: CURRENCY_BANK[a.code], name: a.name }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** A statement balance the server accepts: a number, zero or more. Null otherwise. */
export function parseBalance(value: string): number | null {
  const cleaned = value.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Number(cleaned);
}

const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** One line for the user: what was posted, or that nothing needed posting. */
export function describeRevaluation(r: FxRevaluationResult): string {
  const valued = `${r.currency} ${money(r.foreignBalance)} @ ${money(r.rate)} = ${r.baseCurrency} ${money(r.revaluedTo)}`;
  if (!r.entryId || r.difference === 0) return `${valued}. Already matches the books; nothing posted.`;
  const kind = r.difference > 0 ? 'gain (4200)' : 'loss (6800)';
  return `${valued}. Posted an FX ${kind} of ${r.baseCurrency} ${money(Math.abs(r.difference))} (booked was ${money(r.bookedBefore)}).`;
}
