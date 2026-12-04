import type { POSShop } from './types';
type EntryShop = { _id: string; name: string; mode: 'retail' | 'wholesale'; active?: boolean };

// The built-in Retail register is not in posSettings.shops. Since multi-shop
// Phase 4, GET /api/pos/shops says whether this user may use it (retailAllowed);
// a cashier assigned elsewhere never sees it (the server refuses it with 403).
export const RETAIL_SHOP: POSShop = {
  _id: 'retail', name: 'RETAIL', mode: 'retail', color: '#f97316',
  description: 'Front-counter sales', active: true, createdAt: '',
};

export function tillShops<T extends EntryShop>(shops: T[], retailAllowed = true): (T | POSShop)[] {
  return retailAllowed ? [RETAIL_SHOP, ...shops] : shops;
}

export function resolveShopEntry(shopId: string, shops: EntryShop[], retailAllowed = true) {
  if (shopId === 'retail' && !retailAllowed) {
    const first = shops.find(shop => shop.active !== false);
    if (!first) throw new Error("You're not assigned to any register. Ask a manager to assign you to a shop.");
    return { shopId: first._id, mode: first.mode, name: first.name };
  }
  if (shopId === 'retail') return { shopId, mode: 'retail' as const, name: 'Retail' };
  const shop = shops.find(shop => shop._id === shopId && shop.active !== false);
  if (!shop) throw new Error('This shop is unavailable. Select an active shop from Point of Sale.');
  return { shopId: shop._id, mode: shop.mode, name: shop.name };
}

export function historyAccess(adminToken: string | null, posToken: string | null, activeShop: string) {
  return { token: adminToken || posToken, defaultShop: adminToken ? 'all' : activeShop };
}
