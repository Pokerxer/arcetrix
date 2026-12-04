/**
 * Occasion planner services sold as shop products (user decision, 3 Dec 2026:
 * "Service products"). Each planner service maps to ONE storefront product
 * slug; "Add to cart" buys it in the planner's count, and the cart/checkout
 * price it from that listing like any product. Until a listing with this slug
 * exists (created in the admin, any tenant, in stock, NGN price), the service
 * stays with the agent request.
 *
 * One unit of each product = one of what the planner counts:
 *   ice       → one ice bag (SERVICE_RATES.iceBagKg kg)
 *   cooling   → one 6ft × 3ft chest cooler hired for the event
 *   staff     → one server for the event (the long-event ×1.5 is NOT applied)
 *   cocktails → cocktail service for one guest
 * Delivery is charged by checkout; packaging is priced by our team.
 */
export const SERVICE_PRODUCT_SLUGS = {
  ice: 'event-ice-bag',
  cooling: 'event-chest-cooler-hire',
  staff: 'event-server',
  cocktails: 'event-cocktail-service-per-guest',
} as const;

export type ServiceKey = keyof typeof SERVICE_PRODUCT_SLUGS;

export function serviceSlug(key: string): string | undefined {
  return (SERVICE_PRODUCT_SLUGS as Record<string, string>)[key];
}
