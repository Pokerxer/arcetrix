import { describe, expect, it } from 'vitest';
import type { WarehouseLinePricing } from '@/services/warehouseLinePricing.service';
import { cardPrices, costChanges, pricingSummary, transferNumberOf } from './line-pricing-utils';

const entry = (unitCost: number, source: 'purchase' | 'opening' | 'transfer' = 'transfer') => ({
  id: String(unitCost), source, unitCost, quantity: 1, reference: '', purchaseOrderId: null, date: '2026-12-01',
});

const pricing = (over: {
  averageCost?: number | null;
  last?: number | null;
  averagePrice?: number | null;
  lastSale?: number | null;
}): WarehouseLinePricing => ({
  cost: {
    averageCost: over.averageCost ?? null,
    costedUnits: 0,
    uncostedUnits: 0,
    last: over.last ? entry(over.last) : null,
    history: [],
  },
  sales: {
    days: 30, unitsSold: 0, netRevenue: 0, averagePrice: over.averagePrice ?? null,
    customers: { unitsSold: 0, netRevenue: 0, averagePrice: null },
    transfers: { unitsSold: 0, netRevenue: 0, averagePrice: null },
    lastSale: over.lastSale
      ? { unitPrice: over.lastSale, quantity: 6, date: '2026-12-05', reference: 'TRF-1', documentType: 'transfer', documentId: null, destination: null }
      : null,
  },
});

describe('pricingSummary', () => {
  it('headlines the last cost and last sale; stock value stays on the lot average', () => {
    const s = pricingSummary(pricing({ averageCost: 9520, last: 9000, averagePrice: 17000, lastSale: 17136 }), 8000, 18000, 4);
    expect(s).toMatchObject({ unitCost: 9000, costBasis: 'last', unitPrice: 17136, priceBasis: 'last', margin: 8136, stockValue: 38080, stockValueBasis: 'lots' });
    expect(s.marginPct).toBeCloseTo(90.4, 1);
  });

  it('falls back to lot average, then product cost, and to list price when nothing sold', () => {
    expect(pricingSummary(pricing({ averageCost: 9520, averagePrice: 17000 }), 8000, 18000, 1)).toMatchObject({ unitCost: 9520, costBasis: 'lots', unitPrice: 18000, priceBasis: 'list' });
    expect(pricingSummary(null, 8000, 18000, 2)).toMatchObject({ unitCost: 8000, costBasis: 'product', stockValue: 16000, stockValueBasis: 'product' });
  });

  it('has no margin percentage when cost is zero', () => {
    expect(pricingSummary(null, 0, 100, 1).marginPct).toBeNull();
  });
});

describe('cardPrices', () => {
  it('uses last cost and last sale', () => {
    expect(cardPrices(13600, 12000, 27200, 40000)).toEqual({ cost: 13600, costBasis: 'last', sell: 27200, sellBasis: 'last' });
  });

  it('falls back to the lot average and the list price, or no cost at all', () => {
    expect(cardPrices(null, 12000, null, 40000)).toEqual({ cost: 12000, costBasis: 'lots', sell: 40000, sellBasis: 'list' });
    expect(cardPrices(undefined, 0, 0, 40000)).toEqual({ cost: null, costBasis: null, sell: 40000, sellBasis: 'list' });
  });
});

describe('cost history helpers', () => {
  it('reads transfer numbers from ledger references', () => {
    expect(transferNumberOf('Transfer TRF-2026-000039')).toBe('TRF-2026-000039');
    expect(transferNumberOf('bulk-import')).toBeNull();
  });

  it('reports each change against the previous (older) arrival', () => {
    expect(costChanges([entry(9520), entry(9000), entry(9000)])).toEqual([520, 0, null]);
  });
});
