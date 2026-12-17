'use client';

import { createContext, useContext, useMemo } from 'react';
import { formatCurrency as formatNaira } from '../utils';
import { IS_CURRENCY, type Measure } from './measures';
import { displayCurrency, getCurrencyCode, isBaseCurrency } from '@/lib/currency';

export const AnalysisCurrency = createContext(getCurrencyCode());

export function useAnalysisMoney() {
  const currency = useContext(AnalysisCurrency);
  return useMemo(() => {
    const exact = new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: displayCurrency(currency),
    });
    const compact = new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: displayCurrency(currency),
      notation: 'compact',
      maximumFractionDigits: 1,
    });
    const formatCurrency = (value?: number) =>
      isBaseCurrency(currency) ? formatNaira(value || 0) : exact.format(value || 0);
    const fmtCompact = (number: number) => compact.format(number);
    const fmtAxisVal = (value: number, measure: Measure) => {
      if (measure === 'delay_validation') return `${value.toFixed(1)}m`;
      if (measure === 'margin') return `${value.toFixed(1)}%`;
      if (measure === 'product_qty') return value.toLocaleString('en-NG', { maximumFractionDigits: 6 });
      if (IS_CURRENCY[measure]) return fmtCompact(value);
      return value >= 1000 ? `${Math.round(value / 1000)}K` : String(value);
    };
    const fmtMeasureVal = (value: number, measure: Measure) => {
      if (measure === 'delay_validation') {
        if (value < 1) return `${Math.round(value * 60)}s`;
        if (value >= 60) return `${(value / 60).toFixed(1)}h`;
        return `${value.toFixed(1)}m`;
      }
      if (measure === 'margin') return `${value.toFixed(1)}%`;
      if (measure === 'product_qty') return value.toLocaleString('en-NG', { maximumFractionDigits: 6 });
      return IS_CURRENCY[measure]
        ? formatCurrency(value)
        : String(Math.round(value));
    };
    return { formatCurrency, fmtCompact, fmtAxisVal, fmtMeasureVal };
  }, [currency]);
}
