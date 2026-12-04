const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

process.env.NEXT_PUBLIC_API_URL = 'https://api.example.test';
const root = path.resolve(__dirname, '..');
function load(relative, mocks = {}, cache = new Map()) {
  const filename = path.resolve(root, relative);
  if (path.extname(filename) === '.json') return JSON.parse(fs.readFileSync(filename, 'utf8'));
  if (path.extname(filename) === '.css') return { __esModule: true, default: new Proxy({}, { get: (_target, key) => String(key) }) };
  if (cache.has(filename)) return cache.get(filename).exports;
  const fixture = new Module(filename, module);
  cache.set(filename, fixture);
  fixture.paths = module.paths;
  fixture.require = request => {
    if (request in mocks) return mocks[request];
    if (request === '@/app/fonts') return { fraunces: { className: 'test-display-font' } };
    if (request === '@/context/AuthContext') return { useAuth: () => ({ isAuthenticated: false, isLoading: false, user: null }) };
      if (request === 'next/link') return { __esModule: true, default: ({ children, ...props }) => React.createElement('a', props, children) };
    if (request === 'next/navigation') return { notFound() { throw new Error('NOT_FOUND'); } };
    if (request.startsWith('@/') || request.startsWith('.')) {
      const base = request.startsWith('@/') ? path.join(root, request.slice(2)) : path.resolve(path.dirname(filename), request);
      const target = [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx'].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
      if (target) return load(path.relative(root, target), mocks, cache);
    }
    return require(request);
  };
  fixture._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
  return fixture.exports;
}

test('canonical category guides resolve aliases but reject invented or compound categories', () => {
  const { getCategoryBuyingGuide } = load('lib/categoryBuyingGuide.ts');
  assert.equal(getCategoryBuyingGuide('scotch-whisky').slug, 'scotch');
  assert.equal(getCategoryBuyingGuide('wines').slug, 'wine');
  assert.equal(getCategoryBuyingGuide('GIN').slug, 'gin');
  assert.equal(getCategoryBuyingGuide('gin,rum'), undefined);
  assert.equal(getCategoryBuyingGuide('invented-bottles'), undefined);
});

test('remaining subcategories resolve tailored guides under their own parent', () => {
  const { getSubcategoryBuyingGuide, categoryGuideForParams } = load('lib/categoryBuyingGuide.ts');
  const examples = [
    ['red-wine', 'saperavi'],
    ['scotch', 'blended-scotch-whisky'],
    ['glassware', 'champagne-flutes-and-coupes'],
    ['non-alcoholic-alternatives', 'ready-to-drink-mocktails'],
    ['tea', 'herbal-tisane'],
  ];
  const descriptions = new Set();
  for (const [category, subcategory] of examples) {
    const guide = getSubcategoryBuyingGuide(category, subcategory);
    assert.ok(guide?.searchTitle, subcategory);
    assert.match(guide.description, /Nigeria/);
    assert.ok(guide.description.length <= 160);
    assert.equal(categoryGuideForParams({ category, subcategory }), guide);
    assert.equal(getSubcategoryBuyingGuide('wrong-parent', subcategory), undefined);
    descriptions.add(guide.description);
  }
  assert.equal(descriptions.size, examples.length);
});

test('guided subcategory metadata and buying links match on category and shop routes', async (t) => {
  const parent = { _id: 'wine', slug: 'red-wine', name: 'Red Wine' };
  const subcategory = { _id: 'merlot', slug: 'merlot', name: 'Merlot', parent, status: 'published' };
  let stock = true;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    let data = {};
    if (url.pathname === '/api/categories') data = { categories: [parent] };
    if (url.pathname === '/api/subcategories/slug/merlot') data = { subcategory };
    if (url.pathname === '/api/products/search') data = {
      products: stock ? [{ slug: 'nederburg-the-winemasters-merlot', name: 'Nederburg Merlot' }] : [],
      pagination: { totalResults: stock ? 1 : 0, totalPages: stock ? 1 : 0 },
    };
    return { ok: true, json: async () => ({ success: true, data }) };
  });
  const shop = load('app/shop/page.tsx', shopMocks);
  const detail = load('app/categories/[slug]/[subSlug]/page.tsx', {
    '@/components/UI/OptimizedImage': { __esModule: true, default: () => null },
    '@/components/Banner/PlacementBanner': { __esModule: true, default: () => null },
    '@/components/Banner/linkable-banner': { __esModule: true, default: ({ children }) => children },
    '@/components/UI/DescriptionAudio': { __esModule: true, default: () => null },
  });
  const detailProps = { params: Promise.resolve({ slug: 'red-wine', subSlug: 'merlot' }) };
  const shopProps = { searchParams: Promise.resolve({ category: 'red-wine', subcategory: 'merlot' }) };
  const [detailMeta, shopMeta] = await Promise.all([detail.generateMetadata(detailProps), shop.generateMetadata(shopProps)]);
  assert.equal(shopMeta.title.absolute, 'Merlot Prices in Nigeria | DrinksHarbour');
  assert.equal(detailMeta.title.absolute, shopMeta.title.absolute);
  assert.equal(detailMeta.description, shopMeta.description);
  assert.equal(detailMeta.alternates.canonical, shopMeta.alternates.canonical);
  assert(new URL(shopMeta.alternates.canonical).search === '?category=red-wine&subcategory=merlot');
  for (const page of [await detail.default(detailProps), await shop.default(shopProps)]) {
    const html = renderToStaticMarkup(page);
    assert.match(html, /Choosing your merlot/);
    assert.match(html, /View Nederburg The Winemasters Merlot/);
  }
  const wrongParent = { params: Promise.resolve({ slug: 'white-wine', subSlug: 'merlot' }) };
  assert.equal((await detail.generateMetadata(wrongParent)).robots.index, false);
  stock = false;
  assert.equal((await detail.generateMetadata(detailProps)).robots.index, false);
  assert.doesNotMatch(renderToStaticMarkup(await shop.default(shopProps)), /Choosing your merlot/);
});

test('priority whisky brand pages connect Nigeria price searches to the exact bottles', async (t) => {
  const names = { glenfiddich: 'Glenfiddich', 'the-macallan': 'The Macallan', glenlivet: 'The Glenlivet' };
  t.mock.method(globalThis, 'fetch', async (input) => {
    const slug = new URL(input).pathname.split('/').pop();
    return { ok: true, json: async () => ({ data: { brand: { slug, name: names[slug], status: 'active' } } }) };
  });
  const brandRoute = load('app/brands/[slug]/page.tsx', {
    '@/components/UI/OptimizedImage': { __esModule: true, default: () => null },
    '@/components/Banner/entity-banner-overlay': { __esModule: true, default: () => null },
    '@/components/UI/DescriptionAudio': { __esModule: true, default: () => null },
  });
  const { getWhiskyBrandGuide } = load('lib/whiskyBrandSearch.ts');
  const { withMarketplaceProductCopy } = load('lib/marketplaceProductCopy.ts');
  const { getCategoryBuyingGuide } = load('lib/categoryBuyingGuide.ts');
  const CategoryGuide = load('components/SEO/CategoryBuyingGuide.tsx').default;
  const scotchHtml = renderToStaticMarkup(React.createElement(CategoryGuide, { guide: getCategoryBuyingGuide('scotch') }));
  const titles = new Set();
  for (const slug of Object.keys(names)) {
    const params = Promise.resolve({ slug });
    const meta = await brandRoute.generateMetadata({ params });
    assert.match(meta.title.absolute, /Whisky Prices in Nigeria/);
    assert(meta.alternates.canonical.endsWith(`/brands/${slug}`));
    assert(scotchHtml.includes(`href="/brands/${slug}"`));

    const html = renderToStaticMarkup(await brandRoute.default({ params }));
    for (const bottle of getWhiskyBrandGuide(slug).bottles) {
      assert(html.includes(`href="/product/${bottle.slug}"`), bottle.slug);
      const product = { metaTitle: '', metaDescription: '', stock: 4 };
      const copy = withMarketplaceProductCopy(product, bottle.slug);
      assert.match(copy.metaTitle, /Price (?:in )?Nigeria$/);
      assert(copy.metaTitle.length + ' | DrinksHarbour'.length <= 60, copy.metaTitle);
      assert(copy.metaDescription.length <= 160, bottle.slug);
      assert.equal(copy.stock, product.stock);
      titles.add(copy.metaTitle);
    }
  }
  assert.equal(titles.size, 11);
});

test('category-only buying context is suppressed for combined filters and later pages', () => {
  const { categoryGuideForParams } = load('lib/categoryBuyingGuide.ts');
  assert.equal(categoryGuideForParams({ category: 'gin' }).slug, 'gin');
  assert.equal(categoryGuideForParams({ category: 'gin', page: '1' }).slug, 'gin');
  for (const extra of [{ page: '2' }, { brand: 'Test' }, { subcategory: 'pink' }, { origin: 'UK' }, { search: 'pink' }, { sale: 'true' }, { minPrice: '2000' }]) {
    assert.equal(categoryGuideForParams({ category: 'gin', ...extra }), undefined);
  }
});

test('Search Console product batches serve distinct metadata on marketplace routes', async (t) => {
  const earlierTargets = {
    'salamanca-tequila-blanco': 'Salamanca Tequila Blanco',
    'chivita-apple-juice': 'Chivita Apple Juice',
    'royal-salute-21-years': 'Royal Salute 21',
    'santa-rita-tres-medallas-sauvignon-blanc': 'Santa Rita 3 Medallas Sauvignon Blanc',
    'lagavulin-16-year-old-43': 'Lagavulin 16',
    'amabile-di-rosa-sweet-rose': 'Amabile di Rosa Sweet Rosé',
    'bold-98-irish-whiskey': 'Bold 98 Irish Whiskey',
    '13-secrets-tempranillo-rioja': '13 Secrets Rioja Tempranillo',
    'carillonade-bordeaux-red-wine': 'Carillonade Bordeaux Red Wine',
    'cazcabel-tequila-reposado': 'Cazcabel Reposado Tequila',
    'glen-silvers-blended-scotch-whisky': 'Glen Silvers Scotch Whisky',
    'swartland-serengeti-sweet-white': 'Serengeti Sweet White Wine',
    'angel-non-alcoholic-sparkling-red-grape-wine': 'Angel Sparkling Red Grape (Non-Alcoholic)',
    'frontera-cabernet-sauvignon-red-wine': 'Frontera Cabernet Sauvignon',
    'hennessy-paradis': 'Hennessy Paradis Cognac',
    'chivita-pineapple-juice': 'Chivita Pineapple Juice',
    'sandeman-fine-ruby-porto': 'Sandeman Fine Ruby Port',
    'teeling-whiskey-18-years': 'Teeling 18 Year Old Whiskey',
    'don-julio-a-ejo-1942': 'Don Julio 1942 Añejo',
    'martell-vs': 'Martell VS Cognac',
  };
  const { catalogueSearchSnippets } = load('lib/catalogueSearchSnippets.ts');
  const latestTargets = Object.entries(catalogueSearchSnippets);
  assert.equal(latestTargets.length, 931);
  const targets = {
    ...earlierTargets,
    ...Object.fromEntries(latestTargets.map(([slug, snippet]) => [slug, snippet.metaTitle])),
  };
  const savedTitle = 'Seller title';
  t.mock.method(globalThis, 'fetch', async (url) => {
    const slug = new URL(url).pathname.split('/').pop();
    const product = { slug, name: targets[slug], seo: { metaTitle: savedTitle } };
    return { ok: true, json: async () => ({ data: { product } }) };
  });
  const mocks = {
    'commerce-core': {
      ...load('../../../packages/commerce-core/src/default-variant.ts'),
      ...load('../../../packages/commerce-core/src/commerce-policy.ts'),
    },
    './ProductClient': { __esModule: true, default: () => null },
    '@/components/Banner/product-page-banner-data': { fetchProductBannerSeed: async () => ({}) },
  };
  const marketplace = load('app/product/[slug]/page.tsx', {
    ...mocks,
    '@/lib/tenant': { buildTenantHeaders: async () => ({}) },
  });
  const tenant = load('app/product/[slug]/page.tsx', {
    ...mocks,
    '@/lib/tenant': { buildTenantHeaders: async () => ({ 'x-is-tenant-site': 'true' }) },
  });
  const titles = new Set();
  const descriptions = new Set();
  for (const [slug, name] of Object.entries(targets)) {
    const props = { params: Promise.resolve({ slug }) };
    const meta = await marketplace.generateMetadata(props);
    assert(meta.title.absolute.startsWith(name), slug);
    if (Object.hasOwn(catalogueSearchSnippets, slug)) {
      assert.equal(meta.title.absolute, `${name} | DrinksHarbour`, slug);
      assert.equal(meta.description, catalogueSearchSnippets[slug].metaDescription, slug);
    }
    assert(meta.title.absolute.length <= 60, slug);
    assert.match(meta.description, /Nigeria/);
    assert(meta.description.length <= 160, slug);
    assert.equal(meta.openGraph.description, meta.description, slug);
    assert.equal(meta.twitter.description, meta.description, slug);
    assert.equal(new URL(meta.alternates.canonical).pathname, `/product/${slug}`);
    assert.equal((await tenant.generateMetadata(props)).title.absolute, `${savedTitle} | DrinksHarbour`, slug);
    titles.add(meta.title.absolute);
    descriptions.add(meta.description);
  }
  assert.equal(titles.size, 951);
  assert.equal(descriptions.size, 951);
});

test('selected brand routes publish distinct titles and descriptions while respecting indexing status', async (t) => {
  const { brandSearchSnippets } = load('lib/brandSearchSnippets.ts');
  const entries = Object.entries(brandSearchSnippets);
  assert.equal(entries.length, 214);
  let status = 'active';
  t.mock.method(globalThis, 'fetch', async (input) => {
    const slug = new URL(input).pathname.split('/').pop();
    return { ok: true, json: async () => ({ data: { brand: { slug, name: slug, metaTitle: 'Saved brand title', status } } }) };
  });
  const { generateMetadata } = load('app/brands/[slug]/page.tsx', {
    '@/components/UI/OptimizedImage': { __esModule: true, default: () => null },
    '@/components/Banner/entity-banner-overlay': { __esModule: true, default: () => null },
    '@/components/UI/DescriptionAudio': { __esModule: true, default: () => null },
  });
  const metadataFor = slug => generateMetadata({ params: Promise.resolve({ slug }) });
  const titles = new Set();
  const descriptions = new Set();
  for (const [slug, copy] of entries) {
    const meta = await metadataFor(slug);
    assert.equal(meta.title.absolute, `${copy.metaTitle} | DrinksHarbour`, slug);
    assert(meta.title.absolute.length <= 60, slug);
    assert.equal(meta.description, copy.metaDescription, slug);
    assert(meta.description.length <= 160, slug);
    assert.match(meta.description, /Nigeria/);
    assert.equal(meta.openGraph.description, meta.description, slug);
    assert.equal(meta.twitter.description, meta.description, slug);
    assert.equal(new URL(meta.alternates.canonical).pathname, `/brands/${slug}`);
    titles.add(meta.title.absolute);
    descriptions.add(meta.description);
  }
  assert.equal(titles.size, 214);
  assert.equal(descriptions.size, 214);
  assert.equal((await metadataFor('another-brand')).title.absolute, 'Saved brand title | DrinksHarbour');
  status = 'inactive';
  assert.equal((await metadataFor(entries[0][0])).robots.index, false);
});

const shopMocks = {
  './ShopClient': { __esModule: true, default: () => null },
  '@/components/Shop/recommendations': { fetchInitialRecommendations: async () => [] },
  // ShopPage reads x-tenant-slug to decide the marketplace-only shop pieces.
  'next/headers': { headers: async () => new Headers() },
};

test('targeted category aliases and sitemap use canonical shop URLs', async (t) => {
  const { resolveCatalogueHref } = load('lib/catalogueLinks.ts');
  const aliases = await require('../../next.config.js').redirects();
  for (const [source, destination] of [
    ['/categories/liqueurs', '/shop?category=liqueurs'],
    ['/categories/sparkling-wine/prosecco', '/shop?category=sparkling-wine&subcategory=prosecco'],
  ]) {
    assert.deepEqual(aliases.find(entry => entry.source === source), { source, destination, permanent: true });
    assert.equal(resolveCatalogueHref(source), destination);
  }
  let soju = 0;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    let data = {};
    if (url.pathname === '/api/products/slugs') data = { items: [], categoryCounts: { liqueurs: 3, liqueur: 2, soju, milk: 2, coffee: 0, 'port-wine': 3, 'cocktail-mixers': 0 } };
    if (url.pathname === '/api/subcategories') data = { subcategories: [{ slug: 'prosecco', parent: { slug: 'sparkling-wine' }, productCount: 2 }] };
    return { ok: true, json: async () => ({ data }) };
  });
  const sitemap = load('app/sitemap.ts').default;
  const paths = async () => (await sitemap()).map(({ url }) => decodeURIComponent(url.replace(/^https?:\/\/[^/]+/, '').replaceAll('&amp;', '&')));
  const before = await paths();
  assert(before.includes('/shop?category=liqueurs'));
  assert(before.includes('/shop?category=milk'));
  assert(!before.includes('/shop?category=coffee'));
  assert(before.includes('/shop?category=port-wine'));
  assert(!before.includes('/shop?category=cocktail-mixers'));
  assert(before.includes('/shop?category=sparkling-wine&subcategory=prosecco'));
  for (const alias of [...aliases.map(entry => entry.source), '/shop?category=liqueur', '/shop?category=soju']) {
    assert(!before.includes(alias), alias);
  }
  soju = 1;
  assert((await paths()).includes('/shop?category=soju'));
});

test('Soju indexing follows confirmed shop inventory, including restock and an API outage', async (t) => {
  let total = 0;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    if (url.pathname === '/api/categories') {
      return { ok: true, json: async () => ({ data: { categories: [{ slug: 'soju', name: 'Soju' }] } }) };
    }
    return {
      ok: total !== null,
      json: async () => ({ success: true, data: {
        products: total ? [{ slug: 'soju-bottle' }] : [],
        pagination: { totalResults: total, totalPages: total ? 1 : 0 },
      } }),
    };
  });
  const shop = load('app/shop/page.tsx', shopMocks);
  const metadata = () => shop.generateMetadata({ searchParams: Promise.resolve({ category: 'soju' }) });
  assert.equal((await metadata()).robots.index, false);
  for (total of [1, null]) {
    const meta = await metadata();
    assert.notEqual(meta.robots?.index, false);
    assert(new URL(meta.alternates.canonical).search === '?category=soju');
  }
});

test('whisky articles publish distinct search copy and current-budget and delivery links', () => {
  const { applyWhiskyGuideCopy } = load('app/blog/whiskyGuideCopy.ts');
  const { renderBlock } = load('app/blog/blog-content.tsx');
  const titles = new Set();
  for (const slug of ['best-whisky-brands-to-buy-online-in-nigeria-2026-guide', 'best-whisky-under-90-000-on-drinksharbour-right-now']) {
    const post = applyWhiskyGuideCopy({ slug, content: [
      { type: 'p', text: 'Old intro' },
      { type: 'h2', text: 'Quick-Pick List: Our Top Recommendations Under ₦90,000' },
      { type: 'p', text: 'Every bottle on this list costs less.' },
    ] });
    titles.add(post.seo.metaTitle);
    assert.equal(post.excerpt, post.seo.metaDescription);
    const html = renderToStaticMarkup(React.createElement(React.Fragment, null, post.content.map(renderBlock)));
    assert.doesNotMatch(html, /Old intro/);
    assert.match(html, /href="\/delivery\/abuja"/);
    assert.match(html, /href="\/delivery\/lagos"/);
    if (slug.includes('under-90-000')) {
      assert.match(html, /href="\/shop\?category=whisky&amp;maxPrice=89999"/);
      assert.doesNotMatch(html, /Every bottle on this list costs less/);
    } else {
      assert.match(html, /href="\/brands\/glenfiddich"/);
    }
  }
  assert.equal(titles.size, 2);
});

test('canonical shop has visible category advice with unique metadata without claiming fast delivery everywhere', async () => {
  const original = global.fetch;
  global.fetch = async url => ({ ok: true, json: async () => url.includes('/api/categories')
    ? { data: { categories: [{ name: 'Gin', slug: 'gin', productCount: 12 }, { name: 'Tequila', slug: 'tequila', productCount: 8 }] } }
    : { data: { products: [], total: 0 } } });
  try {
    const shop = load('app/shop/page.tsx', shopMocks);
    const gin = await shop.generateMetadata({ searchParams: Promise.resolve({ category: 'gin' }) });
    const tequila = await shop.generateMetadata({ searchParams: Promise.resolve({ category: 'tequila' }) });
    assert.notEqual(gin.description, tequila.description);
    assert(!/fast delivery across all 36/i.test(gin.description));
    assert(String(gin.alternates.canonical).endsWith('/shop?category=gin'));
    const html = renderToStaticMarkup(await shop.default({ searchParams: Promise.resolve({ category: 'gin' }) }));
    assert.match(html, /Choosing your gin/i);
    assert.match(html, /href="\/authenticity-guarantee"/);
    assert.match(html, /href="\/delivery\/lagos"/);
    const filtered = renderToStaticMarkup(await shop.default({ searchParams: Promise.resolve({ category: 'gin', brand: 'Test' }) }));
    assert(!/Choosing your gin/i.test(filtered));
  } finally { global.fetch = original; }
});

test('product buying content is the same for shoppers and crawlers, and 0% ABV survives schema', async () => {
  const original = global.fetch;
  const product = { _id: 'p1', slug: 'test-alcohol-free', name: 'Test Alcohol Free', abv: 0, originCountry: 'Nigeria', averageRating: 0, reviewCount: 0, availableAt: [] };
  global.fetch = async () => ({ ok: true, json: async () => ({ data: { product } }) });
  const htmlFor = async crawler => {
    const page = load('app/product/[slug]/page.tsx', {
      'commerce-core': {
        ...load('../../../packages/commerce-core/src/default-variant.ts'),
        ...load('../../../packages/commerce-core/src/commerce-policy.ts'),
      },
      'next/headers': { headers: async () => new Headers() },
      './ProductClient': { __esModule: true, default: () => null },
      '@/components/Banner/product-page-banner-data': { fetchProductBannerSeed: async () => ({}) },
      '@/lib/crawlerRequest': { isCrawlerRequest: async () => crawler },
    });
    return renderToStaticMarkup(await page.default({ params: Promise.resolve({ slug: product.slug }) }));
  };
  try {
    const shopperHtml = await htmlFor(false);
    const crawlerHtml = await htmlFor(true);
    assert.equal(shopperHtml, crawlerHtml);
    assert.match(shopperHtml, /About this bottle/);
    assert.match(shopperHtml, /Questions about Test Alcohol Free/);
    assert.match(shopperHtml, /0%/);
    const schemas = [...shopperHtml.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    const schema = schemas.find(item => item['@type'] === 'Product');
    assert(schema.additionalProperty.some(item => item.name === 'ABV' && item.value === '0%'));
    assert.equal(schema.aggregateRating, undefined);
    assert.equal(schema.review, undefined);
    assert(!shopperHtml.includes('FAQPage'), 'FAQ rich results are retired; visible questions are sufficient');
  } finally { global.fetch = original; }
});

test('occasion routes reject unknown occasions and give each supported intent a canonical, useful page', async () => {
  const route = load('app/occasions/[occasion]/page.tsx');
  await assert.rejects(() => route.default({ params: Promise.resolve({ occasion: 'imaginary-event' }) }), /NOT_FOUND/);
  const descriptions = new Set();
  for (const occasion of ['weddings', 'corporate', 'house-parties', 'gifting']) {
    const meta = await route.generateMetadata({ params: Promise.resolve({ occasion }) });
    assert(String(meta.alternates.canonical).endsWith('/occasions/' + occasion));
    assert(meta.description.length <= 160, occasion);
    descriptions.add(meta.description);
    const html = renderToStaticMarkup(await route.default({ params: Promise.resolve({ occasion }) }));
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
    assert.match(html, /href="https:\/\/wa.me\//);
    assert.match(html, /href="\/shipping-info"/);
    assert.match(html, /href="\/shop\?category=/);
    const schemas = [...html.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    assert(schemas.some(schema => schema['@type'] === 'BreadcrumbList'));
  }
  assert.equal(descriptions.size, 4);
});

test('public landing pages are in the sitemap and private application steps are excluded', async () => {
  const original = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ data: [] }) });
  try {
    const urls = (await load('app/sitemap.ts').default()).map(row => row.url);
    for (const route of ['/occasions', '/occasions/weddings', '/occasions/corporate', '/occasions/house-parties', '/occasions/gifting', '/bulk-drinks', '/authenticity-guarantee', '/venues', '/erm', '/new-arrivals', '/business']) {
      assert(urls.some(url => url.endsWith(route)), route);
    }
    assert(!urls.some(url => url.endsWith('/vendors/register/apply')));
    assert(!urls.some(url => new URL(url).pathname.startsWith('/business/')));
    const missing = await load('app/occasions/[occasion]/page.tsx').generateMetadata({ params: Promise.resolve({ occasion: 'missing' }) });
    assert.equal(missing.robots.index, false);
  } finally { global.fetch = original; }
});

test('new arrivals publishes crawlable product links and canonicalizes its old shop entry', async (t) => {
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    assert.equal(url.pathname, '/api/products/new-arrivals');
    return { ok: true, json: async () => ({ success: true, data: { products: [
      { slug: 'recent-whisky', name: 'Recent Whisky' },
      { slug: '../private', name: 'Invalid slug' },
    ] } }) };
  });
  const page = load('app/new-arrivals/page.tsx', {
    'next/headers': { headers: async () => new Headers() },
  });
  const html = renderToStaticMarkup(await page.default());
  assert.match(html, /<h1[^>]*>New Drinks Arrivals<\/h1>/);
  assert.match(html, /href="\/product\/recent-whisky"/);
  assert.doesNotMatch(html, /Invalid slug/);
  const shop = load('app/shop/page.tsx', {
    ...shopMocks,
    'next/headers': { headers: async () => new Headers() },
    'next/navigation': { permanentRedirect(path) { throw new Error(`REDIRECT:${path}`); } },
  });
  const alias = await shop.generateMetadata({ searchParams: Promise.resolve({ tag: 'new-arrival' }) });
  assert.equal(alias.alternates.canonical, page.metadata.alternates.canonical);
  assert.equal(alias.openGraph.url, alias.alternates.canonical);
  await assert.rejects(shop.default({ searchParams: Promise.resolve({ tag: 'new-arrival' }) }), /REDIRECT:\/new-arrivals/);
});

test('business procurement has a distinct canonical, crawlable quote guidance and a bulk buying link', () => {
  const mocks = {
    'next/image': { __esModule: true, default: () => null },
    '@/components/CommerceGuides/CommercialGuide': { __esModule: true, default: ({ children }) => children },
  };
  const business = load('app/business/page.tsx', mocks);
  const bulk = load('app/bulk-drinks/page.tsx', mocks);
  const meta = business.metadata;
  assert.equal(new URL(meta.alternates.canonical).pathname, '/business');
  assert.equal(new URL(bulk.metadata.alternates.canonical).pathname, '/bulk-drinks');
  assert.notEqual(meta.title.absolute, bulk.metadata.title.absolute);
  assert.ok(meta.title.absolute.length <= 60);
  assert.ok(meta.description.length <= 160);
  assert.equal(meta.openGraph.url, meta.alternates.canonical);
  assert.match(meta.openGraph.images[0].url, /party-drinks-abuja/);
  assert.equal(meta.twitter.description, meta.description);
  const html = renderToStaticMarkup(React.createElement(business.default));
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /Bulk Beverage Procurement in Nigeria/);
  assert.match(html, /href="\/business\/requests\/create"/);
  assert.match(html, /href="\/bulk-drinks"/);
  const schema = [...html.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
  assert.equal(schema.find(s => s['@type'] === 'WebPage').url, meta.alternates.canonical);
  const crumbs = schema.find(s => s['@type'] === 'BreadcrumbList').itemListElement;
  assert.deepEqual(crumbs.map(crumb => new URL(crumb.item).pathname), ['/', '/business']);
  assert.match(renderToStaticMarkup(React.createElement(bulk.default)), /href="\/business"/);
});

test('venue details and menus have their own canonical metadata', async () => {
  const location = {
    tenant: { slug: 'test-lounge', name: 'Test Lounge', city: 'Abuja' },
    slug: 'central', name: 'Central', bookingMode: 'request',
    menu: { sections: [{ items: [{ name: 'Test drink' }] }] },
  };
  let menuAvailable = true;
  const mocks = {
    '@/components/Venues/location-view': { __esModule: true, default: () => null },
    './server': {
      assertVenueHost: async slug => assert.equal(slug, 'test-lounge'),
      publicVenueGet: async path => {
        assert.equal(path, '/test-lounge/central');
        return { ...location, menu: menuAvailable ? location.menu : undefined };
      },
    },
  };
  const props = { params: Promise.resolve({ slug: 'test-lounge', locationSlug: 'central' }) };
  const path = 'app/venues/[slug]/locations/[locationSlug]';
  const detail = load(`${path}/page.tsx`, mocks);
  const menu = load(`${path}/menu/page.tsx`, mocks);
  const [detailMeta, menuMeta] = await Promise.all([detail.generateMetadata(props), menu.generateMetadata(props)]);
  assert.equal(new URL(detailMeta.alternates.canonical).pathname, '/venues/test-lounge/locations/central');
  assert.equal(menuMeta.alternates.canonical, detailMeta.alternates.canonical + '/menu');
  assert.match(detailMeta.description, /Test Lounge in Abuja/);
  assert.notEqual(detailMeta.title.absolute, menuMeta.title.absolute);
  assert.equal(menuMeta.openGraph.url, menuMeta.alternates.canonical);
  menuAvailable = false;
  assert.equal((await menu.generateMetadata(props)).robots.index, false);
});

test('nationwide policy and city routes render current timing and are discoverable', async () => {
  const original = global.fetch;
  global.fetch = async () => ({ ok: true, json: async () => ({ data: [] }) });
  try {
    const sitemap = await load('app/sitemap.ts').default();
    const robots = load('app/robots.ts').default();
    const origin = new URL(robots.sitemap).origin;
    assert.equal(robots.sitemap, origin + '/sitemap.xml');
    for (const [route, file, timing] of [
      ['/shipping-info', 'layout.tsx', /within 48 hours/],
      ['/delivery/abuja', 'page.tsx', /before noon/],
      ['/delivery/lagos', 'page.tsx', /within 48 hours/],
    ]) {
      const page = load('app' + route + '/' + file);
      assert.equal(page.metadata.alternates.canonical, origin + route);
      assert.notEqual(page.metadata.robots?.index, false);
      assert.equal(sitemap.filter(row => row.url === origin + route).length, 1);
      assert(robots.rules.every(group => !group.disallow.some(prefix => route.startsWith(prefix))));
      assert.match(renderToStaticMarkup(React.createElement(page.default)), timing);
    }
    const shipping = load('app/shipping-info/page.tsx');
    const shippingHtml = renderToStaticMarkup(React.createElement(shipping.default));
    assert.match(shippingHtml, /Same-day options for eligible Abuja\/FCT orders.*within 48 hours/);
    assert.doesNotMatch(shippingHtml, /[0-9]+(?:–[0-9]+)? business days/);
    assert.match(shippingHtml, /href="\/delivery\/abuja"/);
    assert.match(shippingHtml, /href="\/delivery\/lagos"/);
    const faq = load('app/faqs/layout.tsx');
    const markup = renderToStaticMarkup(React.createElement(faq.default));
    const schema = JSON.parse(markup.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    const delivery = schema.mainEntity.find(entry => entry.name === 'How long does delivery take?');
    assert.match(delivery.acceptedAnswer.text, /Same-day options for eligible Abuja\/FCT orders.*1–2 days \(within 48 hours\)/);
    const faqPage = load('app/faqs/page.tsx');
    const faqHtml = renderToStaticMarkup(React.createElement(faqPage.default));
    assert(faqHtml.includes(delivery.acceptedAnswer.text));
    assert.match(faqHtml, /href="\/shipping-info"/);
  } finally { global.fetch = original; }
});

test('enquiry intent tracking has fixed non-PII fields and works when analytics is unavailable', () => {
  const original = global.window;
  const calls = [];
  global.window = { gtag: (...args) => calls.push(args) };
  try {
    const { trackCommercialEnquiry } = load('lib/commercialEnquiry.ts', { './consent': { hasConsent: () => true } });
    trackCommercialEnquiry('weddings');
    assert.deepEqual(calls, [['event', 'commercial_enquiry_click', { enquiry_type: 'weddings', contact_method: 'whatsapp' }]]);
    global.window = {};
    assert.doesNotThrow(() => trackCommercialEnquiry('bulk'));
  } finally { global.window = original; }
});

test('accepted contact enquiries emit a lead event without putting personal text in analytics', () => {
  const original = global.window;
  const calls = [];
  global.window = { gtag: (...args) => calls.push(args) };
  try {
    const { trackContactLead } = load('lib/commercialEnquiry.ts', { './consent': { hasConsent: () => true } });
    trackContactLead('product');
    trackContactLead('person@example.com');
    assert.deepEqual(calls, [
      ['event', 'generate_lead', { lead_type: 'contact', contact_subject: 'product' }],
      ['event', 'generate_lead', { lead_type: 'contact', contact_subject: 'other' }],
    ]);
    global.window = { gtag() { throw new Error('Tag failed'); } };
    assert.doesNotThrow(() => trackContactLead('product'));
  } finally { global.window = original; }
});

test('age gate remains usable when browser storage is blocked', () => {
  const original = global.localStorage;
  global.localStorage = { getItem() { throw new Error('Storage blocked'); } };
  try {
    const Gate = load('components/AgeGate/AgeGate.tsx').default;
    const html = renderToStaticMarkup(React.createElement(Gate));
    assert.match(html, /role="dialog"/);
    assert.match(html, /Yes, I am 18 or older/);
  } finally { global.localStorage = original; }
});

test('review invitation appears only after delivery and links each purchased bottle once', () => {
  const Request = load('components/Product/DeliveredReviewRequest.tsx').default;
  const items = [{ product: { name: 'Gin', slug: 'test-gin' } }, { product: { name: 'Gin', slug: 'test-gin' } }, { product: null }];
  assert.equal(renderToStaticMarkup(React.createElement(Request, { status: 'pending', items })), '');
  assert.equal(renderToStaticMarkup(React.createElement(Request, { status: 'cancelled', items })), '');
  const html = renderToStaticMarkup(React.createElement(Request, { status: 'delivered', items }));
  assert.equal((html.match(/href="\/product\/test-gin"/g) || []).length, 1);
  assert.match(html, /Reviews/);
  assert.match(html, /honest feedback/i);
  assert.equal(renderToStaticMarkup(React.createElement(Request, { status: 'delivered', items: [{ product: null }] })), '');
});

test('Abuja gifting presents crawlable shopping paths and one canonical storefront', async () => {
  const route = load('app/occasions/[occasion]/page.tsx');
  const props = { params: Promise.resolve({ occasion: 'gifting' }) };
  const meta = await route.generateMetadata(props);
  assert.match(meta.title.absolute, /gift delivery in Abuja/i);
  assert.match(meta.openGraph.description, /personal message/i);
  assert.match(String(meta.alternates.canonical), /\/occasions\/gifting$/);
  const html = renderToStaticMarkup(await route.default(props));
  assert.match(html, /Send a drinks gift in Abuja/);
  for (const category of ['champagne', 'whisky', 'non-alcoholic']) {
    assert(html.includes(`href="/shop?category=${category}"`), category);
  }
  assert.match(html, /href="#shop-gifts"/);
  assert.match(html, /href="#occasion-chat"/);
  assert.match(html, /href="\/delivery\/abuja"/);
  const schemas = [...html.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
  assert(schemas.some(schema => schema['@type'] === 'CollectionPage'));
  assert(!schemas.some(schema => schema['@type'] === 'Product'));
});

test('gift storefront only suggests buyable catalog offers and keeps a verified alcohol-free option', async () => {
  const original = global.fetch;
  global.fetch = async url => {
    const category = new URL(url).searchParams.get('category');
    const offer = {
      _id: 'offer-1', tenant: { _id: 'seller-1', name: 'Sample seller' },
      sizes: [{ _id: 'size-1', size: '75cl', stock: 3, pricing: { websitePrice: 25000 } }],
    };
    const product = { _id: category, slug: category, name: category, availableAt: [offer] };
    const products = category === 'non-alcoholic'
      ? [{ ...product, abv: 5, slug: 'unsuitable' }, { ...product, abv: 0 }]
      : [{ ...product, slug: 'packaging', isGiftPackaging: true }, product];
    return { ok: true, json: async () => ({ data: { products } }) };
  };
  try {
    const offers = await load('components/Occasions/gifting/giftCatalogue.ts').loadGiftOffers();
    assert.deepEqual(offers.map(offer => offer.product.slug), ['champagne', 'whisky', 'non-alcoholic']);
    assert(offers.every(offer => offer.price === 25000 && offer.size._id === 'size-1'));
  } finally {
    global.fetch = original;
  }
});

test('wedding storefront shows shopping and wedding briefs on the established canonical', async () => {
  const route = load('app/occasions/[occasion]/page.tsx');
  const props = { params: Promise.resolve({ occasion: 'weddings' }) };
  const meta = await route.generateMetadata(props);
  assert.match(meta.title.absolute, /Wedding drinks in Abuja/i);
  assert.match(String(meta.alternates.canonical), /\/occasions\/weddings$/);
  assert.match(meta.openGraph.images[0].url, /wedding-drinks-abuja/);
  const html = renderToStaticMarkup(await route.default(props));
  assert.match(html, /href="#shop-wedding-drinks"/);
  assert.match(html, /href="#occasion-planner"/);
  for (const category of ['champagne', 'wine', 'beer', 'non-alcoholic']) {
    assert(html.includes(`href="/shop?category=${category}"`), category);
  }
  const schemas = [...html.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
  assert(schemas.some(schema => schema['@type'] === 'CollectionPage'));
  assert(schemas.some(schema => schema['@type'] === 'BreadcrumbList'));
  assert(!schemas.some(schema => schema['@type'] === 'Product'));
});

test('Abuja party storefront keeps the party canonical and direct shopping and brief links', async () => {
  const route = load('app/occasions/[occasion]/page.tsx');
  const props = { params: Promise.resolve({ occasion: 'house-parties' }) };
  const meta = await route.generateMetadata(props);
  assert.match(meta.title.absolute, /Party drinks in Abuja/i);
  assert.match(String(meta.alternates.canonical), /\/occasions\/house-parties$/);
  assert.match(meta.openGraph.images[0].url, /party-drinks-abuja/);
  const html = renderToStaticMarkup(await route.default(props));
  assert.match(html, /href="#shop-party-drinks"/);
  assert.match(html, /href="#occasion-planner"/);
  assert.match(html, /id="occasion-planner"/);
  assert.match(html, /\/occasions\/house-parties\/birthday/);
  assert.match(html, /\/occasions\/house-parties\/cocktails/);
  for (const category of ['beer', 'gin', 'wine', 'non-alcoholic']) {
    assert(html.includes(`href="/shop?category=${category}"`), category);
  }
  const schemas = [...html.matchAll(/<script[^>]*>(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
  assert(schemas.some(schema => schema['@type'] === 'CollectionPage'));
  assert(schemas.some(schema => schema['@type'] === 'BreadcrumbList'));
  assert(!schemas.some(schema => schema['@type'] === 'Product'));
});

test('shop metadata indexes valid pages, strips tracking, and excludes nonexistent pagination', async t => {
  let response = 'ok';
  t.mock.method(globalThis, 'fetch', async url => {
    if (!url.includes('/api/products/search?')) {
      return { ok: true, json: async () => ({ data: { categories: [{ name: 'Wine', slug: 'wine', productCount: 30 }] } }) };
    }
    const page = Number(new URL(url).searchParams.get('page'));
    const pagination = response === 'missing' ? undefined : { totalResults: 30, totalPages: 2 };
    return {
      ok: response !== 'error',
      json: async () => ({
        success: true,
        data: { products: page <= 2 ? [{ slug: 'example' }] : [], pagination },
      }),
    };
  });
  const shop = load('app/shop/page.tsx', shopMocks);
  const metadata = params => shop.generateMetadata({ searchParams: Promise.resolve(params) });
  const valid = await metadata({ page: '2', utm_source: 'newsletter' });
  assert.match(valid.title.absolute, /Page 2/);
  assert.equal(new URL(valid.alternates.canonical).search, '?page=2');
  assert.equal(valid.openGraph.url, valid.alternates.canonical);
  assert.equal(valid.openGraph.title, valid.title.absolute);
  assert.equal(valid.twitter.title, valid.title.absolute);
  const category = await metadata({ category: 'wines', page: '2', gclid: 'tracking' });
  assert.equal(new URL(category.alternates.canonical).search, '?category=wine&page=2');
  const search = await metadata({ search: 'gin', page: '2' });
  assert.equal(search.robots.index, false);
  const missing = await metadata({ page: '3' });
  assert.equal(missing.robots.index, false);
  assert.equal(missing.alternates, undefined);
  const sale = await metadata({ sale: 'true', page: '99' });
  assert.equal(new URL(sale.alternates.canonical).pathname, '/deals');
  assert.doesNotMatch(sale.title.absolute, /Page 99/);
  for (response of ['error', 'missing']) {
    const unverified = await metadata({ page: '2' });
    assert.equal(unverified.robots?.index, undefined);
    assert.equal(new URL(unverified.alternates.canonical).search, '?page=2');
  }
});

test('privacy notice renders current rights, recipients, and withdrawal routes', () => {
  const mocks = {
    'framer-motion': {
      AnimatePresence: ({ children }) => children,
      motion: { span: ({ animate, transition, ...props }) => React.createElement('span', props) },
    },
  };
  const Privacy = load('app/privacy-policy/PrivacyClient.tsx', mocks).default;
  const Layout = load('app/privacy-policy/layout.tsx', mocks).default;
  const html = renderToStaticMarkup(React.createElement(Layout, null, React.createElement(Privacy)));
  for (const anchor of ['legal-bases', 'ai-processing', 'data-retention', 'your-rights', 'contact']) {
    assert.match(html, new RegExp(`id="${anchor}"`));
  }
  assert.match(html, /22 November 2026/);
  assert.match(html, /"dateModified":"2026-11-22"/);
  assert.match(html, /href="mailto:privacy@drinksharbour.com"/);
  assert.match(html, /href="https:\/\/ndpc\.gov\.ng\/"/);
  assert.match(html, /href="\/cookie-policy#managing"/);
  assert.match(html, /Anthropic/);
  assert.match(html, /request human review/);
  assert.match(html, /notify the NDPC within 72 hours/);
  assert.doesNotMatch(html, /continued use.*constitutes acceptance|NDPA \/ NDPR compliant|purged within 30 days/i);
});

test('Scotch and red wine buying guides link directly to supported product pages', async t => {
  t.mock.method(globalThis, 'fetch', async url => ({
    ok: true,
    json: async () => url.includes('/api/categories')
      ? { data: { categories: [
        { name: 'Scotch Whisky', slug: 'scotch', productCount: 30 },
        { name: 'Red Wine', slug: 'red-wine', productCount: 30 },
      ] } }
      : { success: true, data: { products: [], pagination: { totalResults: 30, totalPages: 2 } } },
  }));
  const shop = load('app/shop/page.tsx', shopMocks);
  for (const [category, slug, label] of [
    ['scotch', 'old-smuggler-blended-scotch-whisky', 'Old Smuggler Blended Scotch Whisky'],
    ['red-wine', 'asconi-agor-sweet-red-wine', 'Asconi Agor Sweet Red Wine'],
  ]) {
    const props = { searchParams: Promise.resolve({ category }) };
    const html = renderToStaticMarkup(await shop.default(props));
    assert.ok(html.includes(`href="/product/${slug}"`));
    assert.ok(html.includes(`View ${label}`));
    const metadata = await shop.generateMetadata(props);
    assert.equal(new URL(metadata.alternates.canonical).search, `?category=${category}`);
    const laterPage = renderToStaticMarkup(await shop.default({
      searchParams: Promise.resolve({ category, page: '2' }),
    }));
    assert.ok(!laterPage.includes(`View ${label}`));
  }
});

test('the previous Lakes product URL redirects only to an available replacement listing', async t => {
  let replacementExists = true;
  t.mock.method(globalThis, 'fetch', async url => {
    const slug = new URL(url).pathname.split('/').pop();
    const ok = replacementExists && slug === 'the-lakes-salted-caramel-vodka-liqueur';
    return { ok, json: async () => ({ data: { product: { slug, name: 'The Lakes' } } }) };
  });
  const page = load('app/product/[slug]/page.tsx', {
    'commerce-core': {
      ...load('../../../packages/commerce-core/src/default-variant.ts'),
      ...load('../../../packages/commerce-core/src/commerce-policy.ts'),
    },
    'next/headers': { headers: async () => new Headers() },
    'next/navigation': {
      notFound() { throw new Error('NOT_FOUND'); },
      permanentRedirect(pathname) { throw new Error('REDIRECT ' + pathname); },
    },
    './ProductClient': { __esModule: true, default: () => null },
    '@/components/Banner/product-page-banner-data': { fetchProductBannerSeed: async () => ({}) },
  });
  const props = { params: Promise.resolve({ slug: 'lakes-salted-caramel-vodka' }) };
  await assert.rejects(page.default(props), /REDIRECT \/product\/the-lakes-salted-caramel-vodka-liqueur/);
  replacementExists = false;
  await assert.rejects(page.default(props), /NOT_FOUND/);
});

test('a renamed product URL 301s to its current slug only when that page renders', async t => {
  let targetRenders = true;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const { pathname } = new URL(url);
    calls.push(pathname);
    if (pathname === '/api/products/slug-redirect/martini-prosecco-doc') {
      return { ok: true, json: async () => ({ data: { slug: 'martini-prosecco-doc-sparkling-wine' } }) };
    }
    const slug = pathname.split('/').pop();
    const ok = targetRenders && pathname.startsWith('/api/products/slug/') && slug === 'martini-prosecco-doc-sparkling-wine';
    return { ok, json: async () => ({ data: { product: { slug, name: 'Martini Prosecco' } } }) };
  });
  const page = load('app/product/[slug]/page.tsx', {
    'commerce-core': {
      ...load('../../../packages/commerce-core/src/default-variant.ts'),
      ...load('../../../packages/commerce-core/src/commerce-policy.ts'),
    },
    'next/headers': { headers: async () => new Headers() },
    'next/navigation': {
      notFound() { throw new Error('NOT_FOUND'); },
      permanentRedirect(pathname) { throw new Error('REDIRECT ' + pathname); },
    },
    './ProductClient': { __esModule: true, default: () => null },
    '@/components/Banner/product-page-banner-data': { fetchProductBannerSeed: async () => ({}) },
  });
  const props = { params: Promise.resolve({ slug: 'martini-prosecco-doc' }) };
  await assert.rejects(page.default(props), /REDIRECT \/product\/martini-prosecco-doc-sparkling-wine/);
  targetRenders = false;
  await assert.rejects(page.default(props), /NOT_FOUND/);
  // An unknown slug asks the resolver once and still 404s.
  await assert.rejects(page.default({ params: Promise.resolve({ slug: 'never-existed' }) }), /NOT_FOUND/);
  assert.ok(calls.includes('/api/products/slug-redirect/never-existed'));
});

test('919 marketplace products render distinct buying guidance and a relevant category link', async t => {
  const products = [
    'asconi-agor-sweet-red-wine', 'old-smuggler-blended-scotch-whisky',
    'swartland-serengeti-sweet-white', 'bold-98-irish-whiskey',
    'martell-chanteloup-xxo', 'aman-tequila-reposado',
    'the-macallan-15-years-old-double-cask-collection', 'glenfiddich-18-years-old',
    'four-cousins-sweet-red', 'four-cousins-sweet-white',
    'santa-rita-120-reserva-especial-chardonnay', 'veuve-clicquot-brut-yellow-label-champagne',
    'johnnie-walker-red-label',
    '13-secrets-tempranillo-rioja',
    '19-crimes-the-banished',
    '19-crimes-the-uprising-red',
    '1979-raices-argentinas-sweet-red-blend',
    '818-eight-reserve-anejo-tequila',
    '818-tequila-a-ejo',
    '818-tequila-blanco',
    '818-tequila-reposado',
    'aberfeldy-21-years-old-highland-single-malt-scotch-whisky',
    'aberfeldy-23-years-double-cask',
    'absolut-mandrin-flavoured-vodka',
    'absolut-original-vodka',
    'absolut-raspberry',
    'absolut-vanilia-flavoured-vodka',
    'akashi-blended-whisky-sherry-cask-finish',
    'aman-tequila-blanco',
    'aman-tequila-rosa-blanco',
    'amaro-montenegro-italian-herbal-liqueur',
    'andre-brut-california-sparkling-wine',
    'angostura-1824-premium-aged-rum-12-years',
    'antinori-tignanello-toscana-igt-red-wine',
    'apothic-red-winemaker-s-blend',
    'appleton-estate-8-year-old-reserve-jamaica-rum',
    'ardbeg-25-years',
    'ardbeg-heavy-vapours',
    'ardbeg-wee-beastie-5-years',
    'armand-de-brignac-ace-of-spades-brut-gold-champagne',
    'armand-de-brignac-ace-of-spades-brut-ros-champagne',
    'jameson-black-barrel-reserve-series-irish-whiskey',
    'johnnie-walker-black-label-12-years-old-blended-scotch-whisky',
    'johnnie-walker-green-label-15-years-old-blended-malt-scotch-whisky',
    'jose-cuervo-especial-reposado-tequila',
    'kavalan-concertmaster-port-cask-finish',
    'kopke-20-years-old-port-wine',
    'kwv-classic-collection-moscato-white-wine',
    'lagavulin-16-year-old-43',
    'laurent-perrier-cuvee-rose',
    'louis-roederer-collection-brut-champagne',
    'kwv-classic-collection-sauvignon-blanc-white-wine',
    'louis-roederer-cristal-brut-champagne',
  ];
  const { catalogueBuyingNotes, getProductBuyingNote } = load('lib/productBuyingNotes.ts');
  const catalogueSlugs = batches => batches.flatMap(batch =>
    Object.values(batch).flatMap(entries => entries.map(([slug]) => slug)),
  );
  const previousSlugs = catalogueSlugs(catalogueBuyingNotes.slice(0, 2));
  const additionalSlugs = catalogueSlugs(catalogueBuyingNotes.slice(2, 5));
  const expansionSlugs = catalogueSlugs(catalogueBuyingNotes.slice(5, 8));
  const remainingSlugs = catalogueSlugs(catalogueBuyingNotes.slice(8));
  assert.equal(products.length, 53);
  assert.equal(previousSlugs.length, 100);
  assert.equal(additionalSlugs.length, 200);
  assert.equal(expansionSlugs.length, 400);
  assert.equal(remainingSlugs.length, 166);
  const allSlugs = [...products, ...previousSlugs, ...additionalSlugs, ...expansionSlugs, ...remainingSlugs];
  assert.equal(new Set(allSlugs).size, 919);
  const titles = new Set();
  const answers = new Set();
  const descriptions = new Set();
  const { productSearchDescriptions } = load('lib/productSearchDescriptions.ts');
  const targeted = Object.keys(productSearchDescriptions);
  assert.equal(targeted.length, 21);
  assert(targeted.every(slug => allSlugs.includes(slug)));
  t.mock.method(globalThis, 'fetch', async url => {
    const slug = new URL(url).pathname.split('/').pop();
    const product = { _id: 'sample', slug, name: slug.replace(/-\d{13}$/, '').replaceAll('-', ' '), availableAt: [] };
    if (slug === 'the-macallan-15-years-old-double-cask-collection') {
      product.seo = { metaDescription: 'Old bourbon and sherry casks copy.' };
      product.shortDescription = 'The Macallan 15 Years Old Double Cask blends ex-bourbon and sherry casks.';
    }
    return { ok: true, json: async () => ({ data: { product } }) };
  });
  const page = load('app/product/[slug]/page.tsx', {
    'commerce-core': {
      ...load('../../../packages/commerce-core/src/default-variant.ts'),
      ...load('../../../packages/commerce-core/src/commerce-policy.ts'),
    },
    'next/headers': { headers: async () => new Headers() },
    './ProductClient': { __esModule: true, default: () => null },
    '@/components/Banner/product-page-banner-data': { fetchProductBannerSeed: async () => ({}) },
  });
  for (const slug of allSlugs) {
    const note = getProductBuyingNote(slug);
    assert.ok(note, slug);
    titles.add(note.question);
    answers.add(note.answer);
    const props = { params: Promise.resolve({ slug }) };
    const html = renderToStaticMarkup(await page.default(props));
    const metadata = await page.generateMetadata(props);
    assert.equal(new URL(metadata.alternates.canonical).pathname, `/product/${slug}`);
    assert.ok(metadata.title.absolute.length <= 60, slug);
    assert.ok(metadata.description.length >= 65 && metadata.description.length <= 160, slug);
    assert.match(metadata.description, /[.!?]$/, slug);
    assert.equal(metadata.openGraph.description, metadata.description);
    assert.equal(metadata.twitter.description, metadata.description);
    descriptions.add(metadata.description);
    if (Object.hasOwn(productSearchDescriptions, slug)) {
      assert.equal(metadata.description, productSearchDescriptions[slug], slug);
    }
    if (slug === 'the-macallan-15-years-old-double-cask-collection') {
      assert.match(metadata.description, /sherry-seasoned American and European oak/);
      assert.match(html, /sherry-seasoned American and European oak/);
      assert.doesNotMatch(html, /bourbon and sherry casks/);
    } else if (slug === 'asconi-agor-sweet-red-wine') {
      assert.match(metadata.description, /Asconi Agor Sweet Red Wine prices and bottle sizes in Nigeria/);
    }
    assert.ok(html.includes(renderToStaticMarkup(note.question)), slug);
    assert.ok(html.includes(renderToStaticMarkup(note.answer)), slug);
    assert.ok(html.includes(`href="/shop?category=${note.category}"`), slug);
    if (note.comparison) {
      assert.notEqual(note.comparison.slug, slug);
      assert.ok(html.includes(`href="/product/${note.comparison.slug}"`), slug);
      assert.ok(html.includes(renderToStaticMarkup(note.comparison.label)), slug);
    }
  }
  assert.equal(titles.size, 919);
  assert.equal(answers.size, 919);
  assert.equal(descriptions.size, 919);
  assert.deepEqual(
    getProductBuyingNote('the-macallan-whisky-15-years-double-cask'),
    getProductBuyingNote('the-macallan-15-years-old-double-cask-collection'),
  );
  assert.deepEqual(
    getProductBuyingNote('veuve-clicquot-brut-champagne'),
    getProductBuyingNote('veuve-clicquot-brut-yellow-label-champagne'),
  );
  assert.equal(getProductBuyingNote('constructor'), undefined);
});

test('category landing pages render distinct buying guides on the canonical listing', async t => {
  const categories = [
    'scotch', 'red-wine', 'white-wine', 'sparkling-wine', 'champagne', 'tequila', 'brandy', 'wine',
    'milk', 'soft-drinks', 'syrup', 'yogurt-drink', 'coffee', 'soda', 'juice', 'rose-wine',
    'vodka', 'rum', 'ready-to-drink-cocktails', 'japanese-whisky', 'irish-whiskey', 'bourbon',
    'gin', 'beer', 'liqueurs', 'world-whisky', 'rye-whiskey', 'port-wine', 'fortified-wine',
    'bitters', 'glassware', 'decanters-carafes', 'beauty-grooming', 'cocktail-mixers',
    'gift-sets-hampers', 'non-alcoholic-alternatives', 'snacks-treats', 'drinkware-flasks',
    'home-living', 'tea', 'water', 'bar-tools-equipment', 'cocktail-serving-accessories',
    'functional-drinks', 'soju',
  ];
  t.mock.method(globalThis, 'fetch', async url => ({
    ok: true,
    json: async () => url.includes('/api/categories')
      ? { data: { categories: categories.map(slug => ({ slug, name: slug, productCount: 30 })) } }
      : { success: true, data: { products: [], pagination: { totalResults: 30, totalPages: 2 } } },
  }));
  const { getCategoryBuyingGuide, categoryGuideForParams } = load('lib/categoryBuyingGuide.ts');
  const shop = load('app/shop/page.tsx', shopMocks);
  const titles = new Set();
  const descriptions = new Set();
  for (const category of categories) {
    const props = { searchParams: Promise.resolve({ category }) };
    const guide = getCategoryBuyingGuide(category);
    const html = renderToStaticMarkup(await shop.default(props));
    assert.ok(html.includes(guide.advice), category);
    for (const example of guide.examples ?? []) assert.ok(html.includes(`href="/product/${example.slug}"`), category);
    const meta = await shop.generateMetadata(props);
    assert.equal(new URL(meta.alternates.canonical).search, `?category=${category}`);
    if (guide.searchTitle) assert.equal(meta.title.absolute, `${guide.searchTitle} | DrinksHarbour`);
    assert.ok(meta.description.length <= 160, category);
    assert.equal(meta.openGraph.description, meta.description, category);
    assert.equal(meta.twitter.description, meta.description, category);
    titles.add(meta.title.absolute);
    descriptions.add(meta.description);
  }
  assert.equal(titles.size, categories.length);
  assert.equal(descriptions.size, categories.length);
  for (const [category, subcategory] of [['brandy', 'cognac'], ['scotch', 'aged-18-year-scotch']]) {
    assert.equal(categoryGuideForParams({ category, subcategory }).slug, subcategory);
    assert.equal(categoryGuideForParams({ category, subcategory, page: '2' }), undefined);
    assert.equal(categoryGuideForParams({ category: 'beer', subcategory }), undefined);
  }
});

test('every occasion parent gives a buying handoff and corporate serves shopping even without stock', async t => {
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => ({ data: { products: [] } }) }));
  const route = load('app/occasions/[occasion]/page.tsx');
  for (const occasion of ['weddings', 'corporate', 'house-parties', 'gifting']) {
    const html = renderToStaticMarkup(await route.default({ params: Promise.resolve({ occasion }) }));
    assert.match(html, /aria-label="How to arrange your drinks order"/, occasion);
    assert.match(html, /href="#occasion-planner"/, occasion);
    if (occasion === 'corporate') {
      assert.match(html, /id="shop-corporate-drinks"/);
      assert.match(html, /Shop corporate drinks/);
      assert.match(html, /Send your corporate brief/);
    }
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    const collection = schemas.find(schema => schema['@type'] === 'CollectionPage');
    assert.equal(collection.mainEntity['@type'], 'ItemList');
    assert(collection.mainEntity.itemListElement.length > 0);
  }
});

test('homepage occasions slider renders all guide links and labelled slide controls', () => {
  const OccasionHomeLinks = load('components/Occasions/OccasionHomeLinks.tsx').default;
  const html = renderToStaticMarkup(React.createElement(OccasionHomeLinks));
  assert.match(html, /aria-labelledby="home-occasions-title"/);
  assert.match(html, /aria-roledescription="carousel"/);
  for (const [slug, label] of [['gifting', 'Gifts'], ['weddings', 'Weddings'], ['house-parties', 'Parties']]) {
    assert.ok(html.includes(`href="/occasions/${slug}"`));
    assert.ok(html.includes(`aria-label="Show ${label.toLowerCase()}"`));
  }
  assert.match(html, /href="\/occasions"/);
});
