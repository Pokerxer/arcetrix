const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Renders the Featured Products container with its card and contexts mocked,
// so only the shelf-tab logic (index.tsx + home-engagement.ts) is exercised.
function load(file, mocks) {
  const fixture = new Module(file, module);
  fixture.paths = module.paths;
  fixture.require = request => {
    if (mocks[request]) return { __esModule: true, ...mocks[request] };
    if (request.startsWith('.')) {
      const base = path.resolve(path.dirname(file), request);
      const found = ['.ts', '.tsx'].map(ext => base + ext).find(p => fs.existsSync(p));
      if (found) return load(found, mocks);
    }
    return require(request);
  };
  fixture._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }, fileName: file,
  }).outputText, file);
  return fixture.exports;
}

const passthrough = new Proxy({}, { get: (_, tag) => ({ children, initial, animate, exit, whileInView, viewport, whileHover, variants, ...rest }) => React.createElement(tag, rest, children) });
const mocks = {
  '@/context/ShoppingLocationContext': { useShoppingLocation: () => ({ location: null, revision: 0 }) },
  '@/lib/shoppingRequest': { shoppingHeaders: () => ({}) },
  'framer-motion': { motion: passthrough, AnimatePresence: ({ children }) => children },
  '@/context/CartContext': { useCart: () => ({ addToCart() {}, removeFromCart() {}, cartState: { cartArray: [] } }) },
  '@/context/ModalCartContext': { useModalCartContext: () => ({ openModalCart() {} }) },
  '@/context/WishlistContext': { useWishlist: () => ({ wishlistState: { wishlistArray: [] }, addToWishlist() {}, removeFromWishlist() {} }) },
  '@/context/ModalWishlistContext': { useModalWishlistContext: () => ({ openModalWishlist() {} }) },
  './mapApiProduct': {
    filterFeatured: list => list.filter(p => p.isFeatured === true),
    mapApiProductToProduct: p => ({ ...p, averageRating: 0, reviewCount: 0, availableAt: [] }),
  },
  './FeaturedProductCard': { default: ({ product, ribbon }) => React.createElement('article', { 'data-ribbon': ribbon || 'Featured' }, product.name) },
  './FeaturedProductsHeader': { default: () => null, FeaturedProductsCta: () => null },
  './FeaturedProductsSkeleton': { default: () => null },
};
const FeaturedProducts = load(path.join(__dirname, 'index.tsx'), mocks).default;
const featured = [{ _id: 'f1', name: 'Featured bottle', price: 90000, isFeatured: true }];

test('admin-flagged shelves add Staff picks / Gift-ready tabs; All stays the server default', () => {
  const html = renderToStaticMarkup(React.createElement(FeaturedProducts, {
    initialProducts: featured,
    staffPicks: [{ _id: 's1', name: 'Staff bottle', price: 20000, isStaffPick: true }],
    giftReady: [{ _id: 'g1', name: 'Gift bottle', price: 40000, isGiftReady: true }],
  }));
  assert.match(html, />All</);
  assert.match(html, />Staff picks</);
  assert.match(html, />Gift-ready</);
  assert.doesNotMatch(html, /Under ₦25k/); // the only featured product is over the ceiling
  assert.match(html, /aria-pressed="true"[^>]*>All</);
  assert.match(html, /data-ribbon="Featured">Featured bottle/);
  assert.doesNotMatch(html, /Staff bottle|Gift bottle/);
});

test('no tab row when no shelf beyond All has products', () => {
  const html = renderToStaticMarkup(React.createElement(FeaturedProducts, { initialProducts: featured, staffPicks: [], giftReady: [] }));
  assert.doesNotMatch(html, /Filter featured products/);
  assert.match(html, /Featured bottle/);
});
