'use client';

import { useAccountShopInterests } from '@/context/AccountShopInterests';

export default function ShopInterestSettings() {
  const settings = useAccountShopInterests();
  if (!settings?.account) return null;

  return (
    <section aria-labelledby="shop-interest-settings" className="rounded-xl border border-stone-200 bg-white px-6 py-5 shadow-sm">
      <h2 id="shop-interest-settings" className="text-sm font-black text-stone-900">Shop personalization</h2>
      <p className="mt-2 text-sm text-stone-600">
        Use catalogue interests from the past 30 days of searches and product views so your For you recommendations follow you to another device. Turning sync on imports eligible interests from this browser. Turning it off clears interests saved to your account.
      </p>
      <button type="button" disabled={settings.loading} onClick={() => settings.toggle(!settings.enabled)}
        className="mt-3 rounded-lg border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-900 disabled:opacity-50">
        {settings.loading ? 'Loading…' : settings.enabled ? 'Turn off and clear saved interests' : 'Turn on and sync recent interests'}
      </button>
      {settings.enabled && <button type="button" disabled={settings.loading} onClick={settings.download}
        className="ml-2 mt-3 rounded-lg border border-stone-200 px-3 py-2 text-sm font-semibold text-stone-900 disabled:opacity-50">
        Download saved interests
      </button>}
      {settings.error && <p role="alert" className="mt-2 text-sm text-red-700">Shop interest sync is unavailable. Try again shortly.</p>}
    </section>
  );
}
