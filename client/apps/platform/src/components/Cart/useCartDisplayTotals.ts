'use client';
import { getEffectiveUnitPrice, type CartItem } from '@/context/CartContext';
import { cartLineCurrency } from '@/lib/market/lineCurrency';
import { useMarket } from '@/context/MarketContext';

/**
 * Cart subtotal + savings as the shopper should SEE them. Nigeria (or flag off): the
 * context's own `cartTotal` / `totalSavings`, untouched. Another market: each line is
 * converted from its own currency (`cartLineCurrency`) before summing, so a cart mixing
 * naira and pounds adds like with like. `total` is null when a line has no rate.
 *
 * Display only — checkout, /api/cart and payment always use the lines' own prices.
 */
export function useCartDisplayTotals(
  items: CartItem[],
  cartTotal: number,
  totalSavings: number,
  lineSaving: (item: CartItem) => number,
): { total: number | null; savings: number } {
  const { international, convertSum } = useMarket();
  if (!international) return { total: cartTotal, savings: totalSavings };
  const total = convertSum(items.map((item) => ({
    amount: getEffectiveUnitPrice(item) * (item.quantity || 1),
    currency: cartLineCurrency(item),
  })));
  const savings = convertSum(items.map((item) => ({ amount: lineSaving(item), currency: cartLineCurrency(item) }))) ?? 0;
  return { total, savings };
}
