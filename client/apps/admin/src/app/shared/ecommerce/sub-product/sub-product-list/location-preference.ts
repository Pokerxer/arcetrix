// The Sub-products table's chosen stock location, remembered per tenant so a
// shop manager reopens the table on their own shop. '' = All locations.
const key = (tenantId: string) => `dh:subproducts:location:${tenantId}`;
const locationId = /^[a-f\d]{24}$/i;

export function readLocationPreference(tenantId: string | undefined): string {
  if (!tenantId || typeof localStorage === 'undefined') return '';
  const value = localStorage.getItem(key(tenantId)) ?? '';
  return locationId.test(value) ? value : '';
}

export function writeLocationPreference(tenantId: string | undefined, warehouseId: string) {
  if (!tenantId || typeof localStorage === 'undefined') return;
  if (warehouseId) localStorage.setItem(key(tenantId), warehouseId);
  else localStorage.removeItem(key(tenantId));
}
