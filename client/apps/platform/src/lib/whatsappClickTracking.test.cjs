const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

function load(events, consent) {
  const file = path.join(__dirname, 'whatsappClickTracking.ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  const req = request => {
    if (request === './gtag') return { gtagEvent: (name, params) => { if (consent) events.push([name, params]); } };
    throw new Error('unexpected ' + request);
  };
  new Function('require', 'module', 'exports', js)(req, mod, mod.exports);
  return mod.exports;
}

function page() {
  return new JSDOM(`<header><a id="nav" href="https://wa.me/2347048004020?text=Hi">WA</a></header>
    <main><div data-wa-placement="product_order"><a id="prod" href="https://wa.me/2347048004020?text=2x%20Moet%20for%20Ada"><span id="inner">Order</span></a></div>
    <a id="shop" href="/shop">Shop</a><a id="share" href="https://wa.me/?text=Look%20at%20this">share</a><a id="api" href="https://api.whatsapp.com/send?phone=2347048004020">x</a></main>
    <footer><a id="foot" href="https://wa.me/2347048004020">f</a></footer>`, { url: 'https://www.drinksharbour.com/product/moet' }).window.document;
}

test('every wa.me / api.whatsapp.com click fires whatsapp_click with placement, never the message text', () => {
  const events = [];
  const doc = page();
  const remove = load(events, true).installWhatsAppClickTracking(doc);
  for (const id of ['nav', 'inner', 'shop', 'share', 'api', 'foot']) doc.getElementById(id).click();
  assert.deepEqual(events.map(([, p]) => p.link_placement), ['navigation', 'product_order', 'page', 'footer']);
  assert.ok(events.every(([name, p]) => name === 'whatsapp_click' && p.page_path === '/product/moet' && p.contact_method === 'whatsapp'));
  assert.ok(!JSON.stringify(events).includes('Moet for'), 'prefilled message text must not reach analytics');
  remove();
  doc.getElementById('nav').click();
  assert.equal(events.length, 4, 'listener removed on unmount');
});

test('non-WhatsApp and malformed hrefs are ignored', () => {
  const { isWhatsAppHref } = load([], true);
  assert.equal(isWhatsAppHref('https://wa.me.evil.com/x'), false);
  assert.equal(isWhatsAppHref('not a url'), false);
  assert.equal(isWhatsAppHref(null), false);
  assert.equal(isWhatsAppHref('https://WA.ME/2347048004020'), true);
  assert.equal(isWhatsAppHref('https://wa.me/?text=hi'), false, 'share links are not contact clicks');
  assert.equal(isWhatsAppHref('https://api.whatsapp.com/send?text=hi'), false);
  assert.equal(isWhatsAppHref('https://api.whatsapp.com/send?phone=2347048004020'), true);
});

test('trackWhatsAppClick sends one event for script-opened chats (floating button)', () => {
  const events = [];
  load(events, true).trackWhatsAppClick('floating_button', '/shop');
  assert.deepEqual(events, [['whatsapp_click', { contact_method: 'whatsapp', link_placement: 'floating_button', page_path: '/shop' }]]);
});
