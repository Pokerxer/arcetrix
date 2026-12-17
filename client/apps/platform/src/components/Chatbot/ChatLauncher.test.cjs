const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRoot } = require('react-dom/client');
const { JSDOM } = require('jsdom');
const Module = require('node:module');

// Compile local TS/TSX without adding a test framework to the storefront.
for (const ext of ['.ts', '.tsx']) {
  require.extensions[ext] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
      fileName: filename,
    });
    module._compile(outputText, filename);
  };
}

// Supply the route and resolve the WhatsApp tracking alias without Next.js.
const originalModuleLoad = Module._load;
let pathname = '/';
Module._load = function (request, parent, isMain) {
  if (request === 'next/navigation') return { usePathname: () => pathname };
  if (request === '@/lib/whatsappClickTracking') return { trackWhatsAppClick: () => {} };
  return originalModuleLoad.call(Module, request, parent, isMain);
};

test('closed launcher offers Ask AI without automatically rendering the invitation', () => {
  const Launcher = require('./ChatLauncher.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Launcher, { isOpen: false, unread: 0, onToggle() {} }));
  assert.match(html, /Ask AI/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /Need help choosing a drink/);
});

test('open launcher exposes close control, not unread notification', () => {
  const Launcher = require('./ChatLauncher.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Launcher, { isOpen: true, unread: 2, onToggle() {} }));
  assert.match(html, /Close chat/);
  assert.match(html, /aria-expanded="true"/);
  assert.doesNotMatch(html, /unread messages/);
});

test('closed launcher announces unread messages', () => {
  const Launcher = require('./ChatLauncher.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Launcher, { isOpen: false, unread: 2, onToggle() {} }));
  assert.match(html, /2 unread messages/);
});

test('floating AI control is visible on mobile outside navigation', () => {
  const Launcher = require('./ChatLauncher.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Launcher, { isOpen: false, unread: 0, onToggle() {} }));
  assert.match(html, /<button[^>]*class="[^"]*relative flex/);
  assert.doesNotMatch(html, /<button[^>]*class="[^"]*hidden/);
});

function mountLauncher(t, width, initialPath = '/') {
  const { INVITATION_KEY, INVITATION_DELAY_MS } = require('./chatInvitation.ts');
  const Launcher = require('./ChatLauncher.tsx').default;
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://example.test' });
  const container = window.document.getElementById('root');
  const media = new window.EventTarget();
  const viewport = { width };
  window.matchMedia = (query) => {
    const minWidth = Number(query.match(/min-width: (\d+)px/)?.[1]);
    Object.defineProperty(media, 'matches', { configurable: true, get: () => viewport.width >= minWidth });
    return media;
  };
  const globals = { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true };
  const originalGlobals = Object.fromEntries(Object.keys(globals).map(key => [key, global[key]]));
  Object.assign(global, globals);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const root = createRoot(container);
  t.after(() => {
    React.act(() => root.unmount());
    window.close();
    Object.assign(global, originalGlobals);
    pathname = '/';
  });

  let toggles = 0;
  function navigate(path) {
    pathname = path;
    React.act(() => root.render(React.createElement(Launcher, {
      isOpen: false,
      unread: 0,
      onToggle: () => { toggles++; },
    })));
  }
  navigate(initialPath);
  return {
    navigate,
    resize: (width) => React.act(() => {
      viewport.width = width;
      media.dispatchEvent(new window.Event('change'));
    }),
    waitForInvitation: () => React.act(() => t.mock.timers.tick(INVITATION_DELAY_MS)),
    invitation: () => container.querySelector('aside'),
    launcher: () => container.querySelector('button[aria-expanded]'),
    seen: () => window.sessionStorage.getItem(INVITATION_KEY),
    toggles: () => toggles,
  };
}

test('at 360px the invitation stays absent after the delay and Ask AI can open chat', (t) => {
  const launcher = mountLauncher(t, 360);
  launcher.waitForInvitation();
  assert.equal(launcher.invitation(), null);
  assert.equal(launcher.seen(), null);
  assert.match(launcher.launcher().getAttribute('aria-label'), /Ask AI/);
  React.act(() => launcher.launcher().click());
  assert.equal(launcher.toggles(), 1);
});

test('navigation to checkout cancels the pending timer and leaves it available on desktop shop', (t) => {
  const launcher = mountLauncher(t, 1280);
  launcher.navigate('/checkout');
  launcher.waitForInvitation();
  assert.equal(launcher.invitation(), null);
  assert.equal(launcher.seen(), null);

  launcher.navigate('/shop');
  launcher.waitForInvitation();
  assert.ok(launcher.invitation());
  assert.equal(launcher.seen(), '1');

  launcher.navigate('/login');
  assert.equal(launcher.invitation(), null);
  launcher.navigate('/');
  launcher.waitForInvitation();
  assert.equal(launcher.invitation(), null);
});

test('crossing below the desktop breakpoint cancels a pending invitation and removes a visible one', (t) => {
  const launcher = mountLauncher(t, 1024);
  launcher.resize(1023);
  launcher.waitForInvitation();
  assert.equal(launcher.invitation(), null);
  assert.equal(launcher.seen(), null);

  launcher.resize(1024);
  launcher.waitForInvitation();
  assert.ok(launcher.invitation());
  launcher.resize(360);
  assert.equal(launcher.invitation(), null);
});

test('WhatsApp nav link keeps the configured destination and safe external navigation', () => {
  const WhatsAppNavLink = require('../Navigation/WhatsAppNavLink.tsx').default;
  const { WHATSAPP_URL } = require('../WhatsApp/whatsappLink.ts');
  const html = renderToStaticMarkup(React.createElement(WhatsAppNavLink));
  assert.ok(html.includes(`href="${WHATSAPP_URL}"`));
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /WhatsApp/);
  assert.match(html, /min-h-11/);
});

test('floating WhatsApp sits at the left on mobile, away from Ask AI', () => {
  const WhatsAppButton = require('../WhatsApp/WhatsAppButton.tsx').default;
  const html = renderToStaticMarkup(React.createElement(WhatsAppButton));
  // Audit 2026-12: the mobile inset tightened to left-3 (desktop stays left-5).
  assert.match(html, /^<div class="[^"]*left-3 sm:left-4/);
  assert.doesNotMatch(html, /^<div class="[^"]*hidden/);
  assert.match(html, /safe-area-inset-bottom/);
});

test('WhatsApp stacks above card tooltips but below share and cart dialogs', () => {
  const WhatsAppButton = require('../WhatsApp/WhatsAppButton.tsx').default;
  const html = renderToStaticMarkup(React.createElement(WhatsAppButton));
  const layer = Number(html.match(/^<div class="[^"]*z-\[(\d+)\]/)?.[1]);
  assert.ok(layer > 50, 'must clear product card tooltip layer 50');
  assert.ok(layer < 60, 'must stay below dialog backdrop layer 60');
});

test('mobile navigation has four shopping tabs and no chat entries or chat timers', () => {
  const source = fs.readFileSync(require('node:path').join(__dirname, '../Navigation/MobileBottomNav.tsx'), 'utf8');
  assert.match(source, /grid-cols-4/);
  assert.doesNotMatch(source, /WhatsAppNavLink|mobile-chat-toggle|chatAttention|chat-widget-state|id: "chatbot"/);
});
