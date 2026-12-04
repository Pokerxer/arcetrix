import Script from 'next/script';

/**
 * Google AdSense client ID, e.g. `ca-pub-1234567890123456`.
 * Set NEXT_PUBLIC_ADSENSE_CLIENT_ID to activate; the component is inert
 * (renders nothing) until it is present, so nothing ships to prod by accident.
 *
 * Tolerant of either form of the env value: the bare publisher id
 * (`pub-1234…`) or the full client id (`ca-pub-1234…`). Both normalize to the
 * `ca-pub-` form the loader script, <ins> tag and verification meta require.
 */
const RAW_ADSENSE_ID = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '';
export const ADSENSE_CLIENT_ID = RAW_ADSENSE_ID
  ? RAW_ADSENSE_ID.startsWith('ca-')
    ? RAW_ADSENSE_ID
    : `ca-${RAW_ADSENSE_ID}`
  : '';

// Mounted by TrackingScripts after marketing consent. The publisher ID also
// supplies the static site verification tag in the server layout.
export default function GoogleAdSense() {
  if (!ADSENSE_CLIENT_ID) return null;

  return (
    <Script
      id="google-adsense"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
      strategy="lazyOnload"
      crossOrigin="anonymous"
    />
  );
}
