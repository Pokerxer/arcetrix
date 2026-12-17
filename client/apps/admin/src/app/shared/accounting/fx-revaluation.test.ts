import { describe, expect, it } from 'vitest';
import type { Account, FxRevaluationResult } from '@/services/accounting.service';
import { currencyBanks, describeRevaluation, parseBalance } from './fx-revaluation';

const account = (code: string, name: string) => ({ _id: code, code, name, type: 'asset' }) as unknown as Account;
const result = (extra: Partial<FxRevaluationResult>): FxRevaluationResult => ({
  currency: 'USD', baseCurrency: 'NGN', bankAccount: '1110', foreignBalance: 1610, rate: 1650,
  asOf: '2026-12-08T00:00:00.000Z', bookedBefore: 2576000, revaluedTo: 2656500, difference: 80500, entryId: 'je1', ...extra,
});

describe('fx revaluation helpers', () => {
  it('finds only the Core-created currency bank accounts', () => {
    const banks = currencyBanks([account('1100', 'Bank'), account('1120', 'Bank (GHS)'), account('1110', 'Bank (USD)'), account('1130', 'Petty cash')]);
    expect(banks).toEqual([
      { code: '1110', currency: 'USD', name: 'Bank (USD)' },
      { code: '1120', currency: 'GHS', name: 'Bank (GHS)' },
    ]);
  });

  it('accepts statement balances and rejects the rest', () => {
    expect(parseBalance('1,610.50')).toBe(1610.5);
    expect(parseBalance('0')).toBe(0);
    for (const bad of ['', '-1', 'abc', '1.234', '1e3']) expect(parseBalance(bad)).toBeNull();
  });

  it('describes a gain, a loss and a no-change run', () => {
    expect(describeRevaluation(result({}))).toBe('USD 1,610 @ 1,650 = NGN 2,656,500. Posted an FX gain (4200) of NGN 80,500 (booked was 2,576,000).');
    expect(describeRevaluation(result({ rate: 1550, revaluedTo: 2495500, difference: -80500 }))).toMatch(/FX loss \(6800\) of NGN 80,500/);
    expect(describeRevaluation(result({ difference: 0, entryId: null }))).toMatch(/nothing posted/);
  });
});
