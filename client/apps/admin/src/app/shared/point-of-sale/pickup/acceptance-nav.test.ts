// QA acceptance C1-05 (06-acceptance-tests.md): with the client flag unset the
// POS shows no Pickup Orders entry; it appears only for the exact string "true".
import { afterEach, describe, expect, it, vi } from 'vitest';

type Item = { label: string; href?: string; items?: Item[] };
const flatten = (items: Item[]): Item[] =>
  items.flatMap((i) => [i, ...(i.items ? flatten(i.items) : [])]);

async function loadNav() {
  vi.resetModules();
  const mod = await import('../pos-nav-items');
  return flatten(mod.navItems as Item[]);
}

describe('C1-05: POS navigation is dark unless NEXT_PUBLIC_PICKUP_ENABLED === "true"', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, '', 'false', '1', 'TRUE'])('flag %s → no Pickup Orders entry, no pickup route', async (value) => {
    if (value === undefined) vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', undefined as unknown as string);
    else vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', value);
    const all = await loadNav();
    expect(all.some((i) => /pickup/i.test(i.label))).toBe(false);
    expect(all.some((i) => i.href === '/point-of-sale/pickup')).toBe(false);
  });

  it('flag "true" → exactly one Pickup Orders entry', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', 'true');
    const all = await loadNav();
    expect(all.filter((i) => i.href === '/point-of-sale/pickup').map((i) => i.label)).toEqual(['Pickup Orders']);
  });
});
