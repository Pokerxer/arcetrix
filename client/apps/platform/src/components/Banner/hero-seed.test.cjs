const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const image = { _id: 'hero', type: 'hero', placement: 'home_hero', image: { url: 'https://res.cloudinary.com/drinks/image/upload/v1/hero.jpg', alt: 'Current homepage promotion' } };
function load(file) {
  const fixture = new Module(file, module);
  fixture.paths = module.paths;
  fixture.require = request => {
    if (request === '@/lib/api') return { API_URL: 'https://api.test' };
    if (request === './banner-link') return { BannerClickLayer: () => null };
    if (request === '@/components/UI/OptimizedImage') return { __esModule: true, default: ({ priority, fill, unoptimized, ...props }) => React.createElement('img', props) };
    if (request === '@/lib/fetchWithAuth') return { fetchWithAuth: (...args) => fetch(...args) };
    if (request === '@/lib/banner-request') return load(require('node:path').resolve(__dirname, '../../lib/banner-request.ts'));
    if (request === '@/lib/deliveryCopy') return load(require('node:path').resolve(__dirname, '../../lib/deliveryCopy.ts'));
    return require(request);
  };
  fixture._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
  return fixture.exports;
}
test('complete homepage banner seed renders its image before client JavaScript runs', () => {
  const Hero = load(__dirname + '/HeroBanner.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Hero, { initialBanners: [image], initialBannersComplete: true }));
  assert.match(html, /alt="Current homepage promotion"/);
  assert.match(html, /aria-label="Promotional banners"/);
  assert.match(html, /image\/upload\/v1\/hero.jpg/);
});
test('complete empty banner seed does not show a spinner that later collapses', () => {
  const Hero = load(__dirname + '/HeroBanner.tsx').default;
  assert.equal(renderToStaticMarkup(React.createElement(Hero, { initialBanners: [], initialBannersComplete: true })), '');
});
test('image-only cover artwork is protected from mobile zoom in the server-rendered slide', () => {
  const Hero = load(__dirname + '/HeroBanner.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Hero, {
    initialBanners: [{ ...image, imageFit: 'cover', ctaLink: '/product/drumshanbo-gunpowder-irish-gin' }],
    initialBannersComplete: true,
  }));

  assert.match(html, /object-cover max-sm:object-contain/);
  assert.match(html, /max-sm:min-h-0[^>]*role="region"/);
  const slide = html.match(/<div[^>]*aria-roledescription="slide"[^>]*>/)?.[0];
  const parallax = html.match(/<div[^>]*transform:scale\(1\.08\)[^>]*>/)?.[0];
  assert.ok(parallax, 'desktop cover artwork retains its parallax scale');
  assert.match(slide, /max-sm:!transform-none/);
  assert.match(parallax, /max-sm:!transform-none/);
});
test('homepage copy can grow on narrow screens and stays clear of carousel controls', () => {
  const Hero = load(__dirname + '/HeroBanner.tsx').default;
  const promotion = {
    ...image,
    title: 'Celebrate the festive season with DrinksHarbour',
    subtitle: 'Festive collection for friends, family and colleagues',
    description: 'Explore whisky, wine and champagne for your celebrations. Compare bottle sizes and choose a delivery option for your address.',
    ctaText: 'Shop the festive collection',
    ctaLink: '/shop',
    contentPosition: 'bottom-left',
  };
  const html = renderToStaticMarkup(React.createElement(Hero, {
    initialBanners: [promotion, { ...image, _id: 'second' }],
    initialBannersComplete: true,
  }));
  assert.match(html, /class="[^"]*max-sm:grid[^"]*" role="region"/);
  assert.match(html, /max-sm:relative max-sm:col-start-1 max-sm:row-start-1/);
  assert.match(html, /max-sm:pb-16/);
  assert.match(html, /max-sm:bottom-2[^"]*" aria-label="Previous slide"/);
  assert.match(html, /sm:line-clamp-3[^>]*>Explore whisky/);
  assert.match(html, /href="\/shop"[^>]*>Shop the festive collection/);

  const shop = renderToStaticMarkup(React.createElement(Hero, {
    placement: 'shop', initialBanners: [promotion], initialBannersComplete: true,
  }));
  assert.doesNotMatch(shop, /max-sm:grid|sm:line-clamp-3/);
});
