// QA acceptance (06-acceptance-tests.md) — C1-04: with the flag off, no
// "Inspect & Pay at Pickup" UI appears on the product page, cart or checkout.
//  1. Product page + cart: rendering the full pages needs the whole app shell,
//     so this proves it structurally — walk the static + dynamic import graph
//     from every file under src/app/product and src/app/cart and assert that no
//     reachable module is a pickup module or contains pickup copy/endpoints.
//  2. Checkout: the only pickup import is the C1 card, which renders nothing
//     with the flag off (rendered below; also CheckoutPickupOption.test.tsx).
//  3. My-account: the Pickup nav item is absent and both pickup pages 404.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const SRC = path.resolve(__dirname, '../../..');
const PICKUP_DIR = path.join(SRC, 'components/Checkout/pickup');
const PICKUP_MARKERS = [
  /Inspect\s*(&|&amp;)\s*Pay/i,
  /reserve\s*(&|&amp;)\s*inspect/i,
  /Reserve for pickup/i,
  /\/api\/pickup\b/,
  /NEXT_PUBLIC_PICKUP_ENABLED/,
  /components\/Checkout\/pickup/,
];

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return listFiles(p);
    return /\.(tsx?|jsx?|mjs)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec);
  else return null; // package import
  for (const cand of [base, ...['.ts', '.tsx', '.js', '.jsx', '.mjs'].map((x) => base + x), ...['index.ts', 'index.tsx', 'index.js'].map((x) => path.join(base, x))]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

function reachable(entries: string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [...entries];
  const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g;
  while (stack.length) {
    const f = stack.pop() as string;
    if (seen.has(f)) continue;
    seen.add(f);
    const text = fs.readFileSync(f, 'utf8');
    for (const m of text.matchAll(re)) {
      const target = resolveImport(f, m[1] || m[2] || m[3] || m[4]);
      if (target && /\.(tsx?|jsx?|mjs)$/.test(target)) stack.push(target);
    }
  }
  return seen;
}

describe('C1-04: product page and cart cannot show pickup', () => {
  for (const area of ['app/product', 'app/cart']) {
    it(`${area}: no reachable module is pickup code or carries pickup copy`, () => {
      const entries = listFiles(path.join(SRC, area));
      expect(entries.length).toBeGreaterThan(0);
      const graph = reachable(entries);
      expect(graph.size).toBeGreaterThan(entries.length); // the walk really followed imports
      const offenders: string[] = [];
      for (const f of graph) {
        if (f.startsWith(PICKUP_DIR + path.sep)) { offenders.push(`${path.relative(SRC, f)} (pickup module)`); continue; }
        if (/[\\/]app[\\/]my-account[\\/]pickup[\\/]/.test(f)) { offenders.push(`${path.relative(SRC, f)} (pickup page)`); continue; }
        // my-account/_constants.ts is reached for shared data (e.g. the state list); its only pickup
        // content is the NAV_ITEMS entry gated on === 'true', proven absent by the rendered test below.
        if (path.relative(SRC, f) === path.join('app', 'my-account', '_constants.ts')) continue;
        const text = fs.readFileSync(f, 'utf8');
        const hit = PICKUP_MARKERS.find((r) => r.test(text));
        if (hit) offenders.push(`${path.relative(SRC, f)} matches ${hit}`);
      }
      expect(offenders).toEqual([]);
    });
  }

  it('checkout imports exactly one pickup module: the flag-gated C1 card', () => {
    const text = fs.readFileSync(path.join(SRC, 'app/checkout/page.tsx'), 'utf8');
    const pickupImports = [...text.matchAll(/from\s*['"](@\/components\/Checkout\/pickup\/[^'"]+)['"]/g)].map((m) => m[1]);
    expect(pickupImports).toEqual(['@/components/Checkout/pickup/CheckoutPickupOption']);
  });

  it('every storefront module outside the pickup folder that mentions pickup UI is flag-gated', () => {
    const files = listFiles(SRC).filter((f) => !f.startsWith(PICKUP_DIR + path.sep));
    const users = files.filter((f) => /components\/Checkout\/pickup|NEXT_PUBLIC_PICKUP_ENABLED/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(SRC, f)).sort();
    // Known, reviewed entry points. Adding a new one must come with a flag-off test.
    expect(users).toEqual([
      'app/checkout/page.tsx',
      'app/my-account/_constants.ts',
      'app/my-account/pickup/[id]/page.tsx',
      'app/my-account/pickup/page.tsx',
    ]);
  });
});

// ── rendered flag-off checks ───────────────────────────────────────────────
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
}));
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock('@/context/CartContext', () => ({ useCart: () => ({ cartState: { cartArray: [{ selectedSubProductId: 'sp1', selectedSizeId: 'sz1', quantity: 1 }] }, cartStatus: 'loaded' }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ tenant: null, isMainSite: true }) }));
const eligibility = vi.fn();
vi.mock('./pickupApi', () => ({
  pickupApi: { eligibility: (...a: unknown[]) => eligibility(...a), reserve: vi.fn(), mine: vi.fn(), get: vi.fn() },
  PickupApiError: class extends Error {},
}));

afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.resetModules(); eligibility.mockReset(); });

describe('C1-04 / C1-03: rendered with the flag off (unset, "", "false", "1", "TRUE")', () => {
  for (const value of [undefined, '', 'false', '1', 'TRUE']) {
    it(`flag=${JSON.stringify(value)}: checkout card empty, no Pickup nav item, pickup pages 404`, async () => {
      if (value === undefined) vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', undefined as unknown as string);
      else vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', value);
      vi.resetModules();
      const { default: CheckoutPickupOption } = await import('./CheckoutPickupOption');
      const { container } = render(<CheckoutPickupOption />);
      await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
      expect(container.innerHTML).toBe('');
      expect(container.textContent).not.toMatch(/pickup|inspect/i);
      expect(eligibility).not.toHaveBeenCalled();

      const { NAV_ITEMS } = await import('@/app/my-account/_constants');
      expect(NAV_ITEMS.some((n: { href: string; label: string }) => n.href.includes('pickup') || /pickup/i.test(n.label))).toBe(false);

      const { default: ListPage } = await import('@/app/my-account/pickup/page');
      expect(() => ListPage()).toThrow('NEXT_NOT_FOUND');
      const { default: DetailPage } = await import('@/app/my-account/pickup/[id]/page');
      let threw: unknown = null;
      try { await (DetailPage as (p: unknown) => unknown)({ params: Promise.resolve({ id: 'r1' }) }); } catch (e) { threw = e; }
      expect(String(threw)).toContain('NEXT_NOT_FOUND');
    });
  }

  it('control: flag "true" → Pickup nav item present', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', 'true');
    vi.resetModules();
    const { NAV_ITEMS } = await import('@/app/my-account/_constants');
    expect(NAV_ITEMS.filter((n: { href: string }) => n.href === '/my-account/pickup')).toHaveLength(1);
  });
});
