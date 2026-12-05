const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

// Render the real OnSaleHighlight rail with the real commerce-core
// advertisedPriceOf — pins the advertised-price rules (audit 2026-12-04):
// ONE price beside its bottle, OFF badge tied to that bottle, ?size= deep link.
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const COMMERCE_CORE_SRC = path.resolve(__dirname, '../../../../../packages/commerce-core/src');
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  // commerce-core is ESM TypeScript — load its advertised-price module directly
  // so the test pins the real shared rule, not a copy.
  if (request === 'commerce-core') {
    // commerce-core is ESM TypeScript — load its advertised-price module
    // directly so the test pins the real shared rule, not a copy.
    const resolved = Module._load(path.join(COMMERCE_CORE_SRC, 'advertised-price.ts'), module, ...rest);
    return { advertisedPriceOf: resolved.advertisedPriceOf };
  }
  if (request.startsWith('@/')) request = path.resolve(__dirname, '../..', request.slice(2));
  if (!fs.existsSync(request)) {
    const hit = [`${request}.tsx`, `${request}.ts`, path.join(request, 'index.tsx'), path.join(request, 'index.ts')]
      .find(f => fs.existsSync(f));
    if (hit) request = hit;
  }
  return originalLoad.call(this, request, parent, ...rest);
};

const size = (_id, label, websitePrice, originalWebsitePrice = websitePrice, stock = 5) => ({
  _id, size: label, stock, availability: 'in_stock',
  pricing: { websitePrice, originalWebsitePrice, currencySymbol: '₦' },
});

const OnSaleHighlight = require('./OnSaleHighlight.tsx').default;

test('sale card shows the lowest purchasable price beside its bottle and deep-links ?size=', () => {
  const html = renderToStaticMarkup(React.createElement(OnSaleHighlight, {
    products: [{
      _id: 'jameson',
      slug: 'jameson-original',
      name: 'Jameson Original',
      type: 'whiskey',
      availableAt: [{
        isOnSale: true,
        saleType: 'percentage',
        saleDiscountValue: 20,
        sizes: [
          size('20cl-id', '20cl', 8200),
          // Real reduction on the larger size is what admits the product into
          // the rail; the advertised (cheapest) bottle itself stays undiscounted.
          size('450cl-id', '450cl', 172000, 200000),
        ],
      }],
    }],
  }));
  // "From" + the 20cl qualifier travel with the ₦8,200 number.
  assert.match(html, /From\s*₦8,200/);
  assert.match(html, /·\s*20cl/);
  // The link preselects the advertised bottle.
  assert.match(html, /\/product\/jameson-original\?size=20cl-id/);
});

test('strikethrough and OFF badge belong to the advertised bottle', () => {
  const html = renderToStaticMarkup(React.createElement(OnSaleHighlight, {
    products: [{
      _id: 'discounted',
      slug: 'discounted',
      name: 'Discounted Bottle',
      type: 'wine',
      availableAt: [{
        isOnSale: true,
        saleType: 'percentage',
        saleDiscountValue: 18,
        sizes: [
          // The advertised (cheapest) size is the discounted one: 8,200 from 10,000.
          size('small', '20cl', 8200, 10000),
          size('large', '450cl', 172000, 200000),
        ],
      }],
    }],
  }));
  assert.match(html, /₦8,200/);
  assert.match(html, /₦10,000/); // strikethrough of the advertised bottle
  assert.match(html, /18% OFF/); // round((1 - 8200/10000) * 100)
  // The largest size's own bigger discount must NOT drive the badge.
  assert.doesNotMatch(html, /59% OFF/);
});

test('variants pricing the same render one price with its qualifier, no From', () => {
  const html = renderToStaticMarkup(React.createElement(OnSaleHighlight, {
    products: [{
      _id: 'flat',
      slug: 'flat-price',
      name: 'Flat Price Bottle',
      type: 'beer',
      availableAt: [{
        isOnSale: true,
        saleType: 'percentage',
        saleDiscountValue: 5,
        sizes: [size('b1', '65cl', 26000, 28000), size('b2', '70cl', 26000, 28000)],
      }],
    }],
  }));
  assert.doesNotMatch(html, /From/);
  assert.match(html, /₦26,000/);
  assert.match(html, /·\s*65cl/); // lowest-priced tie → the first listed size
});
