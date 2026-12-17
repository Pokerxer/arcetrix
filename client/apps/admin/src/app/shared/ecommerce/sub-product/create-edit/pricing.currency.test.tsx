import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FormProvider, useForm } from 'react-hook-form';
import { afterEach, describe, expect, it } from 'vitest';
import { setActiveCurrency } from '@/lib/currency';
import SubProductPricing from './pricing';

function renderPricing(currency: string) {
  function Harness() {
    const methods = useForm({
      defaultValues: {
        subProductData: {
          currency,
          costPrice: 1050,
          baseSellingPrice: 1600,
          markupPercentage: 52.38,
          roundUp: 'none',
          taxRate: 0,
          pricingStrategy: 'cost_plus',
        },
      },
    });
    return (
      <FormProvider {...methods}>
        <SubProductPricing />
      </FormProvider>
    );
  }
  return renderToStaticMarkup(<Harness />);
}

describe('sub-product pricing module currency', () => {
  afterEach(() => setActiveCurrency('NGN'));

  it('labels prices with the listing currency and formats presets to 2 dp', () => {
    setActiveCurrency('NGN');
    const html = renderPricing('NGN');
    expect(html).toContain('Prices in NGN · Nigerian Naira (₦)');
    expect(html).toContain('₦1,600');
    expect(html).toContain('₦1,050');
    expect(html).toContain('₦1,207.50'); // 15% preset, was "₦1,207.5"
    expect(html).toContain('data-currency-glyph="₦"');
  });

  it('shows a legacy NGN listing in the tenant base currency', () => {
    setActiveCurrency('USD');
    const html = renderPricing('NGN');
    expect(html).toContain('Prices in USD · US Dollar ($)');
    expect(html).toContain('$1,600');
    expect(html).not.toContain('₦');
  });

  it('uses a foreign listing currency over the tenant one', () => {
    setActiveCurrency('NGN');
    const html = renderPricing('GBP');
    expect(html).toContain('£1,600');
    expect(html).toContain('data-currency-glyph="£"');
  });
});
