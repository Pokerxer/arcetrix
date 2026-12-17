// app/shared/purchases/pricelists/constants.ts
import { SUPPORTED_CURRENCY_CODES } from '@/lib/currency';

export const CURRENCIES: readonly string[] = SUPPORTED_CURRENCY_CODES;
export type Currency = string;
export type SortKey = 'name' | 'vendor' | 'items' | 'recent';
