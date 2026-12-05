const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
let probe = { perk: null, loading: true };
function load(file) {
  const fixture = new Module(file, module);
  fixture.paths = module.paths;
  fixture.require = name => {
    if (name === '@/lib/deliveryCopy') return load(path.resolve(__dirname, '../../lib/deliveryCopy.ts'));
    if (name === '@/lib/promoCopy') return load(path.resolve(__dirname, '../../lib/promoCopy.ts'));
    if (name === './deliveryCopy') return load(path.resolve(__dirname, '../../lib/deliveryCopy.ts'));
    if (name === '@/lib/gtag') return { gtagEvent: () => {} };
    if (name === '@/context/FirstOrderPerkContext') return { useFirstOrderPerk: () => probe };
    if (name === 'commerce-core') return load(path.resolve(__dirname, '../../../../../packages/commerce-core/src/first-order-perk.ts'));
    if (name === './banner-link') return { BannerClickLayer: () => null, BannerClickArea: ({children}) => children, isImageClickable: () => false };
    if (name === '@/lib/fetchWithAuth') return { fetchWithAuth: (...args) => fetch(...args) };
    if (name === '@/lib/banner-request') return load(require('node:path').resolve(__dirname, '../../lib/banner-request.ts'));
    return require(name);
  };
  fixture._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
  return fixture.exports;
}
test('product-page promotion is present in server HTML instead of inserted after hydration', () => {
  const Banner = load(__dirname + '/PlacementBanner.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Banner, {
    placement: 'product_page', initialBannersComplete: true,
    initialBanners: [{ _id: 'ad', title: 'Current promotion', placement: 'product_page', image: { url: 'https://example.com/promotion.jpg' } }],
  }));
  assert.match(html, /promotion.jpg/);
  assert.match(html, /aspect-ratio:21\/9/);
});
test('static announcement uses its server seed on the initial render', () => {
  const Banner = load(__dirname + '/AnnouncementBanner.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Banner, {
    layout: 'static', initialBannersComplete: true,
    initialBanners: [{ _id: 'ad', title: 'Current delivery announcement', type: 'announcement', placement: 'header' }],
  }));
  assert.match(html, /Current delivery announcement/);
});
test('pending first-order eligibility adds no fallback strip or empty header space', () => {
  const Banner = load(__dirname + '/FirstOrderPerkBanner.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Banner, { variant: 'bar' }));
  assert.equal(html, '');
  assert.doesNotMatch(html, /Free delivery|first order/i);
});
test('cart eligibility card remains hidden while eligibility is unknown', () => {
  const Banner = load(__dirname + '/FirstOrderPerkBanner.tsx').default;
  assert.equal(renderToStaticMarkup(React.createElement(Banner, { variant: 'card' })), '');
});
test('eligible offers remain dismissible and hidden states leave no replacement strip', async () => {
  const { JSDOM } = Module.createRequire(path.resolve(__dirname, '../../../../admin/package.json'))('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  const previous = { window: global.window, self: global.self, document: global.document, localStorage: global.localStorage, IS_REACT_ACT_ENVIRONMENT: global.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(global, { window: dom.window, self: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true });
  const { createRoot } = require('react-dom/client');
  const Banner = load(__dirname + '/FirstOrderPerkBanner.tsx').default;
  const root = createRoot(document.getElementById('root'));
  const render = props => root.render(React.createElement(Banner, { variant: 'bar', ...props }));
  try {
    const terms = { minSubtotal: 50000, maxWaiver: 5000, waivedAmount: 0, payableFee: 0, states: ['FCT - Abuja'] };
    probe = { loading: false, perk: { ...terms, signedIn: false, eligible: false, reason: 'not_signed_in' } };
    await React.act(async () => render({ returnTo: '/cart' }));
    const copy = document.querySelector('[role="status"] p');
    assert.match(copy.textContent, /Up to ₦5,000 off first delivery/);
    assert.match(copy.textContent, /₦50,000\+ to Abuja\/FCT\. Sign in to claim\./);
    assert.equal(copy.querySelector('.truncate, .hidden'), null);
    assert.equal(document.querySelector('a').getAttribute('href'), '/login?redirect=%2Fcart');
    await React.act(async () => render({ variant: 'card', subtotal: 50_000, returnTo: '/checkout' }));
    assert.match(document.body.textContent, /Sign in to claim/);
    assert.equal(document.querySelector('a').getAttribute('href'), '/login?redirect=%2Fcheckout');

    probe = { loading: false, perk: { ...terms, signedIn: true, eligible: true, reason: 'ok' } };
    await React.act(async () => render());
    assert.match(document.body.textContent, /₦50,000\+ to Abuja\/FCT/);
    assert.doesNotMatch(document.body.textContent, /Sign in|on us/i);
    await React.act(async () => render({ variant: 'card', subtotal: 48_000 }));
    assert.match(document.body.textContent, /Add ₦2,000 to reach the minimum/);
    await React.act(async () => render({ variant: 'card', subtotal: 50_000 }));
    assert.doesNotMatch(document.body.textContent, /to reach the minimum/i);
    await React.act(async () => render());
    await React.act(async () => document.querySelector('button[aria-label="Dismiss offer"]').click());
    assert.equal(document.getElementById('root').innerHTML, '');
    assert.equal(localStorage.getItem('dh_first_order_perk_dismissed'), '1');
    await React.act(async () => root.unmount());
    localStorage.clear();
    const hiddenRoot = createRoot(document.getElementById('root'));
    probe = { loading: false, perk: { ...probe.perk, eligible: false, reason: 'already_purchased' } };
    try {
      await React.act(async () => hiddenRoot.render(React.createElement(Banner, { variant: 'bar' })));
      assert.equal(document.getElementById('root').innerHTML, '');
    } finally { await React.act(async () => hiddenRoot.unmount()); }
  } finally {
    probe = { perk: null, loading: true };
    dom.window.close(); Object.assign(global, previous);
  }
});

test('default delivery announcement qualifies both destinations and links the policy', () => {
  const Banner = load(__dirname + '/AnnouncementBanner.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Banner, {
    layout: 'static', initialBannersComplete: true,
  }));
  const text = html.replace(/<[^>]+>/g, '');
  assert.match(text, /Abuja\/FCT/);
  assert.match(text, /₦2,000,000/);
  assert.match(text, /₦10,000,000/);
  assert.match(html, /href="\/shipping-info"/);
});
