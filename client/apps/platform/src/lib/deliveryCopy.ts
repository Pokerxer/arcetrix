/** Published delivery terms for the DrinksHarbour marketplace. */
export const ELSEWHERE_DELIVERY_WINDOW = '1–2 days (within 48 hours)';
export const NATIONWIDE_DELIVERY_PROMISE = `Same-day options for eligible Abuja/FCT orders. Delivery in ${ELSEWHERE_DELIVERY_WINDOW} elsewhere in Nigeria.`;
export const ABUJA_DELIVERY_ELIGIBILITY = 'Same-day delivery is available for eligible FCT addresses on orders placed before noon, subject to stock.';
/** Short trust-row line; must stay consistent with ABUJA_DELIVERY_ELIGIBILITY. */
export const SAME_DAY_TRUST_LINE = 'Same-day delivery in Abuja on eligible orders before noon';
export const FCT_DELIVERY_AREAS = ['Abuja', 'Gwagwalada', 'Kuje', 'Bwari', 'Kubwa'];
export const FCT_DELIVERY_FEE_RANGE = '₦2,500 – ₦10,000';
export const SOUTHWEST_DELIVERY_FEE_RANGE = '₦20,000 – ₦40,000';

export const DELIVERY_COPY = {
  coverage: 'We deliver to all 36 states and the Federal Capital Territory (FCT).',
  timing: `${NATIONWIDE_DELIVERY_PROMISE} ${ABUJA_DELIVERY_ELIGIBILITY}`,
  fct: '₦2,000,000+ in Abuja/FCT',
  elsewhere: '₦10,000,000+ elsewhere',
  compact: 'Abuja/FCT ₦2m+ · Other states ₦10m+',
  summary: 'Free delivery: ₦2,000,000+ in Abuja/FCT; ₦10,000,000+ elsewhere.',
  minimumOrder: 'There is no minimum order amount. Standard free delivery starts at ₦2,000,000 in Abuja/FCT and ₦10,000,000 in other states. Delivery fees depend on your destination and order; the final fee and any eligible offer are shown at checkout.',
} as const;

export const ROSE_WINE_SEARCH_DESCRIPTION = 'Shop rosé wine online in Nigeria. Compare available bottles, sizes and prices, then check delivery fees and timing for your address.';
