const CHECKOUT_PATH = /^\/(?:cart|checkout|payment|order-confirmation|invoice|venue-pay|my-account\/pay)(?:\/|$)/;
const EDITORIAL_PATH = /^\/blog(?:\/|$)/;

export function storefrontFooterMode(pathname: string | null) {
  if (pathname === '/') return 'home';
  if (pathname && CHECKOUT_PATH.test(pathname)) return 'checkout';
  if (pathname && EDITORIAL_PATH.test(pathname)) return 'editorial';
  return 'standard';
}
