const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRoot } = require('react-dom/client');
const { JSDOM, VirtualConsole } = require('jsdom');

const src = path.resolve(__dirname, '../..');
const marker = name => () => React.createElement('span', { 'data-sdk': name });
const mocks = {
  '@vercel/analytics/next': { Analytics: marker('vercel-analytics') },
  '@vercel/speed-insights/next': { SpeedInsights: marker('speed-insights') },
  'next/script': { __esModule: true, default: ({ id, src }) => React.createElement('span', { 'data-sdk': id ?? src }) },
  'next/navigation': { usePathname: () => '/privacy-policy' },
  'next/link': { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) },
  'framer-motion': {
    AnimatePresence: ({ children }) => children,
    motion: { div: ({ initial, animate, exit, transition, ...props }) => React.createElement('div', props) },
  },
};

function load(relative, cache = new Map()) {
  const filename = path.resolve(src, relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  const fixture = new Module(filename, module);
  cache.set(filename, fixture);
  fixture.paths = module.paths;
  fixture.require = request => {
    if (request in mocks) return mocks[request];
    if (request.startsWith('@/') || request.startsWith('.')) {
      const base = request.startsWith('@/') ? path.join(src, request.slice(2)) : path.resolve(path.dirname(filename), request);
      const target = [base + '.ts', base + '.tsx'].find(file => fs.existsSync(file));
      if (target) return load(target, cache);
    }
    return require(request);
  };
  fixture._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
  return fixture.exports;
}

test('optional tracking waits for the matching choice and stops when consent is withdrawn', async t => {
  const previousEnv = { ...process.env };
  process.env.NEXT_PUBLIC_META_PIXEL_ID = 'test-meta';
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID = 'ca-pub-test';
  t.after(() => {
    for (const key of ['NEXT_PUBLIC_META_PIXEL_ID', 'NEXT_PUBLIC_ADSENSE_CLIENT_ID']) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  });

  const cache = new Map();
  const TrackingScripts = load('components/Analytics/TrackingScripts.tsx', cache).default;
  const CookieConsent = load('components/legal/CookieConsent.tsx', cache).default;
  const AnalyticsTracker = load('components/Analytics/AnalyticsTracker.tsx', cache).default;
  const AdSlot = load('components/Ads/AdSlot.tsx', cache).default;
  const { CONSENT_STORAGE_KEY, COOKIE_SETTINGS_EVENT, writeConsent } = load('lib/consent.ts', cache);
  const { gtagEvent } = load('lib/gtag.ts', cache);
  const { fireAddToCart, firePurchase } = load('lib/pixels.ts', cache);
  const app = React.createElement(React.Fragment, null,
    React.createElement(TrackingScripts), React.createElement(CookieConsent), React.createElement(AnalyticsTracker),
    React.createElement(AdSlot, { slot: 'test-slot' }));
  assert.doesNotMatch(renderToStaticMarkup(app), /data-sdk=|adsbygoogle/);

  const virtualConsole = new VirtualConsole();
  const navigation = [];
  virtualConsole.on('jsdomError', error => navigation.push(error));
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'https://www.drinksharbour.com', virtualConsole,
  });
  const { window } = dom;
  const fetch = t.mock.fn(async () => ({ ok: true }));
  const beacon = t.mock.fn(() => true);
  window.navigator.sendBeacon = beacon;
  const globals = {
    window, document: window.document, localStorage: window.localStorage,
    sessionStorage: window.sessionStorage, navigator: window.navigator,
    CustomEvent: window.CustomEvent, IS_REACT_ACT_ENVIRONMENT: true, fetch,
  };
  const saved = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  const container = document.getElementById('root');
  const root = createRoot(container);
  t.after(async () => {
    await React.act(() => root.unmount());
    window.close();
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  const enabled = () => [...container.querySelectorAll('[data-sdk]')].map(node => node.dataset.sdk);
  const record = (analytics, marketing) => ({ essential: true, preference: false, analytics, marketing, ts: 1 });
  const storedChoice = record(false, false);
  const send = t.mock.fn();
  window.gtag = send;
  await React.act(() => root.render(app));
  assert.deepEqual(enabled(), []);
  assert.equal(window.adsbygoogle, undefined);
  assert.equal(fetch.mock.callCount(), 0);
  gtagEvent('purchase');
  assert.equal(send.mock.callCount(), 0);

  const click = async label => {
    const button = [...container.querySelectorAll('button')].find(node => node.textContent.trim() === label);
    assert.ok(button, label);
    await React.act(() => button.click());
  };
  await click('Reject non-essential');
  assert.deepEqual(enabled(), []);
  assert.equal(JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY)).analytics, storedChoice.analytics);

  await React.act(() => writeConsent(record(true, false)));
  assert.ok(enabled().includes('vercel-analytics'));
  assert.equal(fetch.mock.callCount(), 1);
  assert.match(fetch.mock.calls[0].arguments[0], /\/api\/analytics\/track$/);
  assert.ok(enabled().some(value => value.includes('googletagmanager.com')));
  assert.ok(!enabled().includes('meta-pixel'));
  assert.equal(window.ttq, undefined);
  dom.reconfigure({ url: 'https://tenant.drinksharbour.com' });
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record(false, true)));
  fireAddToCart({ value: 100, currency: 'NGN', content_ids: ['sku'] });
  assert.equal(window.ttq, undefined);
  dom.reconfigure({ url: 'https://www.drinksharbour.com' });
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record(true, false)));
  gtagEvent('purchase');
  assert.equal(send.mock.calls.at(-1).arguments[0], 'event');

  await React.act(() => writeConsent(record(true, true)));
  assert.ok(enabled().includes('google-adsense'));
  assert.ok(enabled().includes('meta-pixel'));
  const sdk = () => document.querySelectorAll('script[src*="analytics.tiktok.com/i18n/pixel/events.js"]');
  assert.equal(sdk().length, 1);
  assert.equal(new URL(sdk()[0].src).searchParams.get('sdkid'), 'DC44G7RC77U6OQMIMIMG');
  assert.equal(window.ttq.filter(call => call[0] === 'page').length, 1);
  fireAddToCart({ value: 200, currency: 'NGN', content_ids: ['sku'], quantity: 2 });
  assert.deepEqual(window.ttq.at(-1)[2].contents, [{ content_id: 'sku', quantity: 2 }]);
  const purchase = { orderId: 'DH-1', value: 200, currency: 'NGN', content_ids: ['sku'], contents: [{ id: 'sku', quantity: 2 }] };
  firePurchase(purchase);
  firePurchase(purchase);
  assert.equal(window.ttq.filter(call => call[1] === 'Purchase').length, 1);
  assert.ok(container.querySelector('.adsbygoogle'));

  await React.act(() => window.dispatchEvent(new window.Event(COOKIE_SETTINGS_EVENT)));
  const switches = [...container.querySelectorAll('[role="switch"]')];
  assert.deepEqual(switches.map(element => element.getAttribute('aria-checked')), ['false', 'true', 'true']);
  const clock = t.mock.method(Date, 'now', () => new Date().getTime() + 10_000);
  window.dispatchEvent(new window.Event('beforeunload'));
  assert.equal(beacon.mock.callCount(), 1);
  await click('Reject non-essential');
  window.dispatchEvent(new window.Event('beforeunload'));
  assert.equal(beacon.mock.callCount(), 1);
  clock.mock.restore();
  assert.deepEqual(enabled(), []);
  assert.ok(navigation.some(error => /navigation/i.test(error.message)));
  assert.equal(container.querySelector('.adsbygoogle'), null);
  const eventCount = send.mock.callCount();
  gtagEvent('purchase');
  assert.equal(send.mock.callCount(), eventCount);
  assert.equal(window.ttq.at(-1)[0], 'revokeConsent');
  const pixelCalls = window.ttq.length;
  fireAddToCart({ value: 100, currency: 'NGN', content_ids: ['sku'] });
  assert.equal(window.ttq.length, pixelCalls);

  // A saved marketing-only choice loads ads without enabling usage measurement.
  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record(false, true)));
  await React.act(() => window.dispatchEvent(new window.StorageEvent('storage', { key: CONSENT_STORAGE_KEY })));
  assert.deepEqual(enabled(), ['meta-pixel', 'google-adsense']);

  localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ ...record(true, true), marketing: 'false' }));
  await React.act(() => window.dispatchEvent(new window.StorageEvent('storage', { key: CONSENT_STORAGE_KEY })));
  assert.deepEqual(enabled(), []);
});
