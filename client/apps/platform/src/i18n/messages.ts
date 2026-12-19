// English storefront strings for the shopping path (header, product cards, cart, checkout,
// age gate). Values are copied VERBATIM from the JSX they replace, so English pages render
// exactly as before. Add a key here first; it.ts / de.ts may only translate keys that exist.
// Legal text (terms, privacy, cookie policy) is deliberately NOT here: it stays English until
// a reviewed translation exists, and must never be machine-translated.
export const en = {
  'header.cart': 'Cart',
  'header.signIn': 'Sign in',
  'header.account': 'Account',
  'header.wishlist': 'Wishlist',
  'header.search': 'Search DrinksHarbour',

  'market.open': 'Change country, language or currency',
  'market.title': 'Country, language & currency',
  'market.language': 'Language',
  'market.currency': 'Currency',
  'market.currencyNote': 'Prices are in {currency}, set by the country you shop in. Prices are never converted.',
  'market.country': 'Country/Region',
  'market.shoppingIn': 'You are shopping in {country}.',
  'market.countryNote': 'You will only see products, stores and delivery locations in {country}.',
  'market.preview': 'Preview',
  'market.save': 'Save changes',
  'market.cancel': 'Cancel',

  'cart.title': 'Shopping Cart',
  'cart.checkingAvailability': 'Checking availability…',
  'cart.close': 'Close cart',
  'cart.subtotal': 'Subtotal',
  'cart.item': 'item',
  'cart.items': 'items',
  'cart.discountSavings': 'Discount savings',
  'cart.calculatedAtCheckout': 'Calculated at checkout',
  'cart.subtotalBeforeDelivery': 'Subtotal before delivery',
  'cart.total': 'Total',
  'cart.checkingCart': 'Checking cart…',
  'cart.proceed': 'Proceed to Checkout',
  'cart.addNote': 'Add Order Note',
  'cart.notePlaceholder': 'Add special instructions...',
  'cart.empty': 'Your cart is empty',
  'cart.emptyHint': 'Add some great drinks to get started!',
  'cart.continue': 'Continue Shopping',
  'cart.loading': 'Loading your cart…',
  'cart.shipping': 'Shipping',
  'cart.tax': 'Tax',
  'cart.free': 'Free',
  'cart.viewFull': 'View Full Cart',
  'cart.resolveOne': 'Resolve {count} issue first',
  'cart.resolveMany': 'Resolve {count} issues first',

  'card.addToCart': 'Add to Cart',
  'card.addToCartUpper': 'Add To Cart',
  'card.outOfStock': 'Out of Stock',
  'card.quickView': 'Quick View',
  'card.from': 'From ',

  'checkout.title': 'Checkout',
  'checkout.orderSummary': 'Order Summary',
  'checkout.notOpenTitle': 'Checkout is not open in {country} yet',
  'checkout.notOpenBody': 'Payments for this market are still being set up. Your cart is saved, and nothing has been charged.',
  'checkout.backToCart': 'Back to cart',

  'ageGate.title': 'Age Verification',
  'ageGate.sells': 'This site sells alcoholic beverages.',
  'ageGate.mustBeBefore': 'You must be ',
  'ageGate.mustBeAfter': ' to enter.',
  'ageGate.yes': 'Yes, I am {age} or older',
  'ageGate.no': 'No, take me back',
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Partial<Record<MessageKey, string>>;

/** Language names, each in its own language (never translated). */
export const LANGUAGE_NAMES = { en: 'English', it: 'Italiano', de: 'Deutsch' } as const;
