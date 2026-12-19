/**
 * The ISO currency a cart line's `price` is in. Lines saved before 2026-12-17 carry none —
 * every cart then was naira, so missing means 'NGN'. Display conversion only.
 */
export const cartLineCurrency = (item: { currency?: string | null }): string => item.currency || 'NGN';
