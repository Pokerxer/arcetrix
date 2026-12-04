const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');

test('business is discoverable from main navigation and public sitemap', () => {
  const header = readFileSync(join(__dirname, '../../components/Header/Header.tsx'), 'utf8');
  const sitemap = readFileSync(join(__dirname, '../sitemap.ts'), 'utf8');
  assert.match(header, /name: "For Business", href: "\/business", primary: true/);
  assert.match(sitemap, /BASE_URL\}\/business`/);
  assert.ok(existsSync(join(__dirname, 'page.tsx')));
});

test('private procurement pages share a noindex authentication boundary', () => {
  const layout = join(__dirname, '(private)', 'layout.tsx');
  assert.ok(existsSync(layout));
  const source = readFileSync(layout, 'utf8');
  assert.match(source, /index: false/);
  assert.match(source, /BusinessSession/);
  for (const path of ['dashboard', 'dashboards', 'register', 'requests', 'requests/create', 'requests/[id]']) {
    assert.ok(existsSync(join(__dirname, '(private)', path, 'page.tsx')), path);
  }
});
