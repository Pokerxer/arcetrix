import { afterEach, describe, expect, it } from 'vitest';
import { setActiveCurrency } from '@/lib/currency';
import { formatListingPrice } from './listing-option-details';

describe('formatListingPrice follows the tenant currency', () => {
  afterEach(() => setActiveCurrency('NGN'));

  it('shows a legacy NGN listing in the tenant base currency, without a US$ prefix', () => {
    setActiveCurrency('USD');
    expect(formatListingPrice(12500.5, 'NGN')).toBe('$12,500.5');
    expect(formatListingPrice(12500, 'USD')).toBe('$12,500');
  });

  it('keeps a real foreign currency on the listing', () => {
    setActiveCurrency('NGN');
    expect(formatListingPrice(10, 'EUR')).toBe('€10');
    expect(formatListingPrice(5000, 'NGN')).toBe('₦5,000');
  });
});
