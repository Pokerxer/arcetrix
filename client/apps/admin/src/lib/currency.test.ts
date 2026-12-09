import { afterEach, describe, expect, it } from 'vitest';
import {
  displayCurrency,
  formatMoney,
  getCurrencyCode,
  getCurrencySymbol,
  isBaseCurrency,
  setActiveCurrency,
  symbolFor,
} from './currency';

afterEach(() => setActiveCurrency('NGN'));

describe('tenant currency', () => {
  it('defaults to NGN and falls back to NGN for unknown codes', () => {
    setActiveCurrency(undefined);
    expect(getCurrencyCode()).toBe('NGN');
    expect(getCurrencySymbol()).toBe('₦');
    setActiveCurrency('XYZ');
    expect(getCurrencyCode()).toBe('NGN');
  });

  it('switches every formatter to the tenant currency', () => {
    setActiveCurrency('ghs');
    expect(getCurrencyCode()).toBe('GHS');
    expect(getCurrencySymbol()).toBe('GH₵');
    expect(formatMoney(1234.5)).toBe('GH₵1,234.50');
    expect(formatMoney(-50, { decimals: 0 })).toBe('-GH₵50');
  });

  it('treats empty and legacy NGN stamps as base money; foreign codes stay foreign', () => {
    setActiveCurrency('KES');
    expect(isBaseCurrency(undefined)).toBe(true);
    expect(isBaseCurrency('NGN')).toBe(true);
    expect(isBaseCurrency('kes')).toBe(true);
    expect(isBaseCurrency('USD')).toBe(false);
    expect(displayCurrency('NGN')).toBe('KES');
    expect(displayCurrency('USD')).toBe('USD');
    expect(symbolFor('NGN')).toBe('KSh');
    expect(symbolFor('EUR')).toBe('€');
  });

  it('formats an explicit currency without changing the tenant one', () => {
    setActiveCurrency('USD');
    expect(formatMoney(10, { currency: 'EUR' })).toBe('€10.00');
    expect(getCurrencyCode()).toBe('USD');
  });
});
