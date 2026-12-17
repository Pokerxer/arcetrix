const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Keep real React rendering; replace only Next routing and remote context hooks.
function load(relative, mocks = {}) {
  const filename = path.resolve(__dirname, relative);
  const fixture = new Module(filename, module);
  fixture.filename = filename;
  fixture.paths = module.paths;
  fixture.require = request => request in mocks
    ? { __esModule: true, ...mocks[request] }
    : require(request);
  fixture._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, filename);
  return fixture.exports;
}

// Evaluate the actual published robots rules using Google's longest-match rule.
function allowed(group, url) {
  const entries = [];
  for (const [key, result] of [['allow', true], ['disallow', false]]) {
    for (const rule of [group[key] || []].flat()) {
      const anchored = rule.endsWith('$');
      const pattern = anchored ? rule.slice(0, -1) : rule;
      const expression = '^' + pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : '');
      if (new RegExp(expression).test(url)) entries.push({ size: rule.replaceAll('*', '').length, result });
    }
  }
  entries.sort((a, b) => b.size - a.size || Number(b.result) - Number(a.result));
  return entries[0]?.result ?? true;
}

test('Next includes metadata in the initial head for AI search and existing HTML-limited bots', () => {
  const { htmlLimitedBots } = require('../../next.config.js');
  const { shouldServeStreamingMetadata } = require('next/dist/server/lib/streaming-metadata');
  assert(htmlLimitedBots instanceof RegExp);
  for (const agent of [
    'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot',
    'Perplexity-User', 'DuckAssistBot', 'bingbot', 'Twitterbot', 'facebookexternalhit',
  ]) {
    assert.equal(shouldServeStreamingMetadata(`Mozilla/5.0 (compatible; ${agent}/1.0)`, htmlLimitedBots.source), false, agent);
  }
  for (const agent of ['Mozilla/5.0 Firefox/145', 'Googlebot/2.1']) {
    assert.equal(shouldServeStreamingMetadata(agent, htmlLimitedBots.source), shouldServeStreamingMetadata(agent), agent);
  }
});

test('IndexNow proof is public on the canonical host only when a valid key is configured', async (t) => {
  const previousKey = process.env.INDEXNOW_KEY;
  t.after(() => {
    if (previousKey === undefined) delete process.env.INDEXNOW_KEY;
    else process.env.INDEXNOW_KEY = previousKey;
  });
  const { GET } = load('./indexnow-key.txt/route.ts');
  const proofUrl = 'https://www.drinksharbour.com/indexnow-key.txt';
  process.env.INDEXNOW_KEY = 'test-proof-1234';
  const response = GET(new Request(proofUrl));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  assert.equal(await response.text(), 'test-proof-1234');
  assert.equal(GET(new Request('https://vendor.drinksharbour.com/indexnow-key.txt')).status, 404);
  process.env.INDEXNOW_KEY = 'invalid key';
  assert.equal(GET(new Request(proofUrl)).status, 404);
  delete process.env.INDEXNOW_KEY;
  assert.equal(GET(new Request(proofUrl)).status, 404);
});

test('IndexNow dry run deduplicates canonical storefront URLs and rejects private and filtered pages', () => {
  const script = path.resolve(__dirname, '../../../../../scripts/seo/submit-indexnow.mjs');
  const run = (...urls) => spawnSync(process.execPath, [script, ...urls], { encoding: 'utf8' });
  const valid = run('/brands/the-macallan', '/shop?subcategory=red-wine&category=wine',
    '/shop?category=wine&subcategory=red-wine');
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /Dry run\. 2 URL/);
  assert.match(valid.stdout, /\/shop\?category=wine&subcategory=red-wine/);
  for (const url of ['/shop?category=wine&q=test', '/my-account', 'https://example.com/product/wine']) {
    assert.equal(run(url).status, 1, url);
  }
});

test('all crawler groups can fetch optimized images without opening search/private URLs', () => {
  for (const group of load('./robots.ts').default().rules) {
    for (const url of [
      '/_next/image?url=%2Fimages%2Flogo.png&w=640&q=75',
      '/_next/image?q=90&w=1080&url=https%3A%2F%2Fres.cloudinary.com%2Ftest.jpg',
      '/_next/static/chunks/app.js',
      '/_next/static/css/app.css',
      '/shop?category=scotch&page=2',
    ]) assert.equal(allowed(group, url), true, url);
    for (const url of ['/shop?q=whisky', '/blog?q=cognac', '/shop?sort=price', '/api/auth/me', '/my-account', '/payment/verify?reference=test']) {
      assert.equal(allowed(group, url), false, url);
    }
  }
});

test('site OnlineStore markup uses organization properties and real logo assets', () => {
  const filename = path.join(__dirname, 'layout.tsx');
  const source = fs.readFileSync(filename, 'utf8');
  const ast = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let initializer;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'localBusinessJsonLd') initializer = node.initializer.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  const { NATIONWIDE_DELIVERY_PROMISE } = load('../lib/deliveryCopy.ts');
  const schema = vm.runInNewContext('(' + initializer + ')', {
    BASE_URL: 'https://www.drinksharbour.com',
    NATIONWIDE_DELIVERY_PROMISE,
  });
  assert.equal(schema['@type'], 'OnlineStore');
  assert(schema.description.includes(NATIONWIDE_DELIVERY_PROMISE));
  assert.match(schema.description, /^Nigeria-based online beverage marketplace/);
  assert(schema.areaServed.some(area => area['@type'] === 'Country' && area.name === 'Nigeria'));
  // These schema.org properties have LocalBusiness/Place domains, not OnlineBusiness.
  for (const key of ['geo', 'openingHoursSpecification', 'currenciesAccepted', 'paymentAccepted', 'priceRange', 'hasMap']) {
    assert.equal(key in schema, false, key + ' is invalid on OnlineStore');
  }
  assert.equal(schema.address.addressCountry, 'NG');
  for (const key of ['logo', 'image']) {
    assert(fs.existsSync(path.join(__dirname, '../../public', new URL(schema[key]).pathname)), key + ' must resolve to a real asset');
  }
});

const link = ({ children, ...props }) => React.createElement('a', props, children);
const routing = { 'next/link': { default: link } };
function anchorText(html) {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, body]) => ({
    attributes,
    text: body.replace(/<[^>]+>/g, '').trim(),
    imageAlt: /<img\b[^>]*alt="[^"]+"/.test(body),
  }));
}

test('footer links have descriptive text and connect key public pages in server HTML', () => {
  const Footer = load('../components/Footer/Footer.tsx', {
    ...routing,
    'next/image': { default: ({ priority, ...props }) => React.createElement('img', props) },
    '@/context/TenantContext': { useTenant: () => ({ tenant: null, isMainSite: true }) },
    '@/lib/api': { API_URL: '' },
    '@/components/Analytics/PreferredSourceButton': { default: () => null },
  }).default;
  const anchors = anchorText(renderToStaticMarkup(React.createElement(Footer)));
  assert(anchors.length > 10);
  for (const a of anchors) assert(a.text || a.imageAlt, 'Empty anchor: ' + a.attributes);
  for (const [href, label] of [
    ['/authenticity-guarantee', 'Authenticity Guarantee'],
    ['/shipping-info', 'Shipping &amp; Delivery'],
    ['/delivery/abuja', 'Abuja Delivery'],
    ['/delivery/lagos', 'Lagos Delivery'],
    ['/returns', 'Returns &amp; Refunds'],
    ['/order-tracking', 'Order Tracking'],
    ['/bulk-drinks', 'Bulk &amp; Case Buying'],
    ['/occasions', 'Shop by Occasion'],
    ['/occasions/weddings', 'Wedding Drinks'],
    ['/occasions/house-parties', 'Party Drinks'],
    ['/occasions/gifting', 'Drinks Gifts'],
    ['/occasions/corporate', 'Corporate Events'],
  ]) {
    const matches = anchors.filter(a => a.attributes.includes(`href="${href}"`));
    assert.deepEqual(matches.map(a => a.text), [label], href);
  }

});

test('the storefront picks the footer by route and reserves the marketplace banner for home', () => {
  const modes = load('../components/Footer/footer-mode.ts');
  const cases = [
    ['/', 'home', true],
    ['/shop', 'standard', false],
    ['/categories/scotch', 'standard', false],
    ['/product/jameson', 'standard', false],
    ['/cart', 'checkout', false],
    ['/checkout', 'checkout', false],
    ['/payment/verify', 'checkout', false],
    ['/order-confirmation', 'checkout', false],
    ['/my-account/pay/quote', 'checkout', false],
    ['/invoice/order', 'checkout', false],
    ['/venue-pay/portion', 'checkout', false],
    ['/my-account/payment-methods', 'standard', false],
    ['/blog', 'editorial', false],
    ['/blog/whisky-guide', 'editorial', false],
    ['/cartography', 'standard', false],
    ['/blogging', 'standard', false],
    [null, 'standard', false],
  ];
  for (const isMainSite of [true, false]) {
    for (const [pathname, mode, banner] of cases) {
      const SiteFooter = load('../components/Footer/SiteFooter.tsx', {
        'next/navigation': { usePathname: () => pathname },
        'next/dynamic': { default: () => ({ placement }) => React.createElement('div', { 'data-placement': placement }) },
        '@/context/TenantContext': { useTenant: () => ({ isMainSite }) },
        './Footer': { default: ({ mode }) => React.createElement('footer', { 'data-mode': mode }) },
        './footer-mode': modes,
      }).default;
      const markup = renderToStaticMarkup(React.createElement(SiteFooter));
      assert(markup.includes(`data-mode="${mode}"`), String(pathname));
      assert.equal(markup.includes('data-placement="footer"'), banner || !isMainSite, String(pathname));
    }
  }
});

test('real footer variants retain discovery and separate the newsletter and editorial prompt', () => {
  const Footer = load('../components/Footer/Footer.tsx', {
    ...routing,
    'next/image': { default: (props) => React.createElement('img', props) },
    '@/context/TenantContext': { useTenant: () => ({ tenant: null, isMainSite: true }) },
    '@/lib/api': { API_URL: '' },
    '@/components/Analytics/PreferredSourceButton': load('../components/Analytics/PreferredSourceButton.tsx'),
  }).default;

  for (const mode of ['home', 'standard', 'editorial', 'checkout']) {
    const markup = renderToStaticMarkup(React.createElement(Footer, { mode }));
    const links = anchorText(markup);
    const hasHref = href => links.some(link => link.attributes.includes(`href="${href}"`));
    assert.equal((markup.match(/<footer\b/g) ?? []).length, 1, mode);
    for (const href of ['/contact', '/returns', '/privacy-policy', '/terms']) assert(hasHref(href), `${mode} ${href}`);
    assert.match(markup, /18\+/);
    assert.equal(/newsletter/i.test(markup), mode === 'home', mode);
    assert.equal(hasHref('https://www.google.com/preferences/favorites?q=www.drinksharbour.com'), mode === 'editorial', mode);
    if (mode === 'checkout') {
      assert.equal(links.length, 4);
      assert(!markup.includes('<details'));
    } else {
      for (const href of ['/shipping-info', '/order-tracking', '/cookie-policy', '/authenticity-guarantee', '/categories', '/brands', '/occasions/gifting', '/shop?category=scotch', '/blog', '/about']) assert(hasHref(href), `${mode} ${href}`);
      assert.equal((markup.match(/<details\b/g) ?? []).length, 4, mode);
      assert(!/<details\b[^>]*\sopen(?:\s|=|>)/.test(markup), mode);
    }
  }
});

test('tenant storefronts retain their own footer on shopping and payment routes', () => {
  const Footer = load('../components/Footer/Footer.tsx', {
    ...routing,
    'next/image': { default: () => null },
    '@/context/TenantContext': { useTenant: () => ({ tenant: { name: 'Example Drinks' }, isMainSite: false }) },
    '@/lib/api': { API_URL: '' },
    '@/components/Analytics/PreferredSourceButton': load('../components/Analytics/PreferredSourceButton.tsx'),
  }).default;

  for (const mode of ['home', 'standard', 'editorial', 'checkout']) {
    const markup = renderToStaticMarkup(React.createElement(Footer, { mode }));
    assert.match(markup, /Example Drinks/);
    assert.match(markup, /Powered by/);
    assert.match(markup, /18\+ only/);
    assert.equal(anchorText(markup).length, 4);
    assert(!/newsletter|preferences\/favorites/.test(markup), mode);
  }
});

for (const linkType of ['internal', 'external']) {
  test(linkType + ' entity banner link contains its offer name as text', () => {
    const Banner = load('../components/Banner/entity-banner-overlay.tsx', {
      ...routing,
      './entity-banner-analytics': { useEntityBannerTracking: () => ({ ref: { current: null }, trackClick() {} }) },
    }).default;
    const html = renderToStaticMarkup(React.createElement(Banner, { link: '/shop?brand=test', linkType, label: 'Test brand' }));
    assert.equal(anchorText(html)[0].text, 'Test brand — view offer');
    const inert = renderToStaticMarkup(React.createElement(Banner, { link: '', label: 'Test brand' }));
    assert.equal(anchorText(inert).length, 0);
  });
}

test('whole-slide promotion links contain anchor text, including their fallback', () => {
  const { BannerClickLayer } = load('../components/Banner/banner-link.tsx', routing);
  for (const [banner, expected] of [
    [{ ctaLink: '/shop', title: 'Browse wine' }, 'Browse wine'],
    [{ ctaLink: '/deals', linkType: 'external' }, 'Open banner link'],
  ]) {
    const html = renderToStaticMarkup(React.createElement(BannerClickLayer, { banner }));
    assert.equal(anchorText(html)[0].text, expected);
  }
  assert.equal(renderToStaticMarkup(React.createElement(BannerClickLayer, {
    banner: { ctaLink: '/shop', imageClickable: false },
  })), '');
});

test('query restrictions match complete parameter names in every position', () => {
  for (const group of load('./robots.ts').default().rules) {
    for (const url of ['/shop?q=wine', '/shop?brand=house&q=wine', '/shop?brand=house&sort=price', '/shop?minPrice=100']) {
      assert.equal(allowed(group, url), false, url);
    }
    for (const url of ['/faqs?faq=delivery', '/shop?resort=abuja', '/shop?campaign_search=summer', '/shop?category=wine&page=2', '/llms.txt', '/cart', '/checkout', '/login']) {
      assert.equal(allowed(group, url), true, url);
    }
    for (const url of ['/api', '/api?route=products', '/api/auth/me']) assert.equal(allowed(group, url), false, url);
  }
});

test('robots sitemap is an absolute HTTPS root URL despite stale or invalid configuration', () => {
  const original = process.env.NEXT_PUBLIC_BASE_URL;
  try {
    for (const [input, expected] of [
      ['http://www.drinksharbour.com/', 'https://www.drinksharbour.com/sitemap.xml'],
      ['http://drinksharbour.com/path?test=1', 'https://www.drinksharbour.com/sitemap.xml'],
      ['https://tenant.drinksharbour.com/store/', 'https://tenant.drinksharbour.com/sitemap.xml'],
      ['not a URL', 'https://www.drinksharbour.com/sitemap.xml'],
      ['ftp://example.com', 'https://www.drinksharbour.com/sitemap.xml'],
      ['http://localhost:3002/', 'http://localhost:3002/sitemap.xml'],
    ]) {
      process.env.NEXT_PUBLIC_BASE_URL = input;
      assert.equal(load('./robots.ts').default().sitemap, expected, input);
    }
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_BASE_URL;
    else process.env.NEXT_PUBLIC_BASE_URL = original;
  }
});

test('sitemap includes sellable brands beyond the first API page', async (t) => {
  const originalApi = process.env.NEXT_PUBLIC_API_URL;
  process.env.NEXT_PUBLIC_API_URL = 'https://api.example';
  t.after(() => {
    if (originalApi === undefined) delete process.env.NEXT_PUBLIC_API_URL;
    else process.env.NEXT_PUBLIC_API_URL = originalApi;
  });
  const requestedPages = [];
  const catalogueRequests = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input, 'https://api.example');
    const payload = { data: {} };
    if (url.pathname === '/api/brands') {
      const page = Number(url.searchParams.get('page'));
      requestedPages.push(page);
      payload.data = {
        brands: page === 1 ? [{ slug: 'first-brand' }] : [
          { slug: 'later-brand', updatedAt: '2026-11-20' },
          { slug: 'unsellable-brand' },
        ],
        pagination: { nextPage: page === 1 ? 2 : null },
      };
    } else if (url.pathname === '/api/products/slugs') {
      catalogueRequests.push({ input, options });
      payload.data = {
        items: [{ slug: 'sellable-bottle', updatedAt: '2026-11-20' }, { slug: 'sellable-bottle' }, { slug: 'invalid/path' }],
        brandCounts: { 'first-brand': 1, 'later-brand': 2 },
      };
    }
    return { ok: true, json: async () => payload };
  });
  const sitemap = load('./sitemap.ts', {
    './blog/api': { getPosts: async () => [] },
    './promotions/promotions-data': { getPromotions: async () => [] },
    '@/lib/commercialPages': { occasionPages: [] },
    '@/lib/occasions': { getOccasionSubpages: () => [] },
    '@/lib/publicCatalogue': load('../lib/publicCatalogue.ts'),
    '@/lib/subcategorySitemap': { dedupeVariantSubcategoryId: (entries) => entries },
    '@/lib/publicSiteOrigin': { publicSiteOrigin: () => 'https://www.drinksharbour.com' },
  }).default;
  const entries = await sitemap();
  const catalogue = load('./catalogue/page.tsx', {
    'next/headers': { headers: async () => new Headers() },
    'next/link': { default: link },
    '@/lib/publicCatalogue': load('../lib/publicCatalogue.ts'),
    '@/lib/publicSiteOrigin': { publicSiteOrigin: () => 'https://www.drinksharbour.com' },
    '@/lib/socialMetadata': load('../lib/socialMetadata.ts'),
  });
  assert.equal(catalogue.metadata.openGraph.url, catalogue.metadata.alternates.canonical);
  assert.equal(catalogue.metadata.twitter.description, catalogue.metadata.description);
  const html = renderToStaticMarkup(await catalogue.default());
  assert.equal(catalogueRequests.length, 2);
  assert.deepEqual(catalogueRequests[0], catalogueRequests[1]);
  assert.equal(catalogueRequests[0].options.next.revalidate, 300);
  const productUrls = entries.filter(({ url }) => url.includes('/product/'));
  assert.deepEqual(productUrls.map(({ url }) => new URL(url).pathname), ['/product/sellable-bottle']);
  assert.equal(productUrls[0].lastModified.toISOString(), '2026-11-20T00:00:00.000Z');
  assert.deepEqual([...html.matchAll(/href="(\/product\/[^"]+)"/g)].map(match => match[1]), ['/product/sellable-bottle']);
  assert.deepEqual(requestedPages, [1, 2]);
  const brands = entries.filter(({ url }) => url.includes('/brands/'));
  assert.deepEqual(brands.map(({ url }) => url.split('/').pop()), ['first-brand', 'later-brand']);
  assert.equal(brands[1].lastModified.toISOString(), '2026-11-20T00:00:00.000Z');
});
