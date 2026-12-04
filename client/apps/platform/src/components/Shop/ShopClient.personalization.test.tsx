import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ShopClient from '@/app/shop/ShopClient';
import { writeConsent } from '@/lib/consent';
import { recordShopProductView } from '@/lib/shop-interests';
import { AccountShopInterestProvider } from '@/context/AccountShopInterests';
import ShopInterestSettings from '@/app/my-account/_components/ShopInterestSettings';

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  router: { push: vi.fn(), replace: vi.fn() },
}));
const account = vi.hoisted(() => ({ id: 'first-account', request: vi.fn() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({
  user: { _id: account.id, role: 'customer' }, isAuthenticated: Boolean(account.id), isLoading: false,
}) }));
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: account.request }));

vi.mock('next/navigation', () => ({
  useSearchParams: () => navigation.params,
  usePathname: () => '/shop',
  useRouter: () => navigation.router,
}));
vi.mock('@/context/ShoppingLocationContext', () => ({
  useShoppingLocation: () => ({ location: null, revision: 0 }),
}));
vi.mock('@/lib/gtag', () => ({ viewItemListEvent: vi.fn() }));
vi.mock('@/components/Shop/ShopHeroBanner', () => ({ default: () => null }));
vi.mock('@/components/Shop/ShopHeroCarousel', () => ({ default: () => null }));
vi.mock('@/components/Shop/RecommendedForYou', () => ({ default: () => null }));
vi.mock('@/components/Shop', () => ({
  default: ({ data }: { data: { name: string }[] }) => (
    <ol aria-label="Shop products">
      {data.map(product => <li key={product.name}>{product.name}</li>)}
    </ol>
  ),
}));

const wine = { name: 'Red wine', type: 'wine', category: { slug: 'wines' }, subCategory: { slug: 'reds' } };
const whisky = { name: 'Scotch whisky', type: 'whisky', category: { slug: 'whisky' }, subCategory: { slug: 'scotch' } };
const generic = [wine, whisky];
const personalized = [whisky, wine];
const consent = { essential: true, preference: true, analytics: false, marketing: false, ts: 1 } as const;
const fetchProducts = vi.fn<typeof fetch>();

function shop() {
  return <ShopClient initialProducts={generic} initialTotal={2} serverPaged />;
}

function names() {
  return within(screen.getByRole('list', { name: 'Shop products' }))
    .getAllByRole('listitem').map(item => item.textContent);
}

async function flushShopFetch() {
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
}

beforeEach(() => {
  navigation.params = new URLSearchParams();
  account.id = 'first-account';
  account.request.mockReset();
  localStorage.clear();
  vi.useFakeTimers();
  fetchProducts.mockReset();
  fetchProducts.mockImplementation(async (_input, init) => {
    const hasInterests = new Headers(init?.headers).has('x-shop-interests');
    return Response.json({ success: true, data: { products: hasInterests ? personalized : generic } });
  });
  vi.stubGlobal('fetch', fetchProducts);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps the server-rendered product order without an interest profile or extra fetch', async () => {
  render(shop());
  await flushShopFetch();

  expect(fetchProducts).not.toHaveBeenCalled();
  expect(names()).toEqual(['Red wine', 'Scotch whisky']);
});

it('loads synced interests on a fresh phone and clears the ranking when sync is disabled', async () => {
  navigation.params = new URLSearchParams('category=spirits');
  account.request.mockImplementation(async (_url, init) => {
    const disabled = init.body && JSON.parse(init.body).action === 'disable';
    return Response.json({ data: {
      accountId: account.id,
      generation: disabled ? null : 'active',
      events: disabled ? [] : [{ source: 'view', keys: ['type:whisky'], timestamp: Date.now() }],
    } });
  });
  render(<AccountShopInterestProvider marketplace><ShopInterestSettings />{shop()}</AccountShopInterestProvider>);
  await act(async () => {});
  await flushShopFetch();
  expect(account.request.mock.calls[0][0]).toContain('/api/users/me/shop-interests');
  expect(names()).toEqual(['Scotch whisky', 'Red wine']);
  await act(async () => { recordShopProductView(wine); });
  expect(JSON.parse(account.request.mock.calls[1][1].body)).toMatchObject({
    accountId: 'first-account', action: 'record', generation: 'active', event: { source: 'view', keys: ['subcategory:reds', 'category:wines', 'type:wine'] },
  });
  const disable = screen.getByRole('button', { name: 'Turn off and clear saved interests' });
  await act(async () => { disable.click(); });
  await flushShopFetch();
  expect(JSON.parse(account.request.mock.calls[2][1].body)).toEqual({ accountId: 'first-account', action: 'disable' });
  expect(names()).toEqual(['Red wine', 'Scotch whisky']);
  expect(localStorage.length).toBe(0);
});

it('never applies one account’s saved interests after switching to another account', async () => {
  navigation.params = new URLSearchParams('category=whisky');
  account.request.mockImplementation(async () => Response.json({ data: {
    accountId: account.id, generation: account.id === 'first-account' ? 'active' : null,
    events: account.id === 'first-account' ? [{ source: 'view', keys: ['type:whisky'], timestamp: Date.now() }] : [],
  } }));
  const app = () => <AccountShopInterestProvider marketplace>{shop()}</AccountShopInterestProvider>;
  const { rerender } = render(app());
  await act(async () => {});
  await flushShopFetch();
  expect(names()).toEqual(['Scotch whisky', 'Red wine']);
  account.id = 'second-account';
  rerender(app());
  await act(async () => {});
  await flushShopFetch();
  expect(names()).toEqual(['Red wine', 'Scotch whisky']);
});

it('reorders the initial shop for a local opt-in profile and restores default order on withdrawal', async () => {
  writeConsent(consent);
  recordShopProductView(whisky);
  render(shop());
  await flushShopFetch();

  const [input, init] = fetchProducts.mock.calls[0];
  expect(new URL(String(input)).pathname).toBe('/api/products/search');
  expect(JSON.parse(new Headers(init?.headers).get('x-shop-interests') ?? '[]')).toEqual([
    ['subcategory:scotch', 12], ['category:whisky', 12], ['type:whisky', 12],
  ]);
  expect(names()).toEqual(['Scotch whisky', 'Red wine']);

  act(() => { writeConsent({ ...consent, preference: false }); });
  await flushShopFetch();

  expect(fetchProducts).toHaveBeenCalledTimes(2);
  expect(new Headers(fetchProducts.mock.calls[1][1]?.headers).has('x-shop-interests')).toBe(false);
  expect(names()).toEqual(['Red wine', 'Scotch whisky']);
});

it.each([
  ['sort=newest', 'sort', 'newest'],
  ['search=whisky', 'q', 'whisky'],
])('honors %s after loading a personalized Shop', async (params, key, value) => {
  writeConsent(consent);
  recordShopProductView(whisky);
  const { rerender } = render(shop());
  await flushShopFetch();
  expect(names()).toEqual(['Scotch whisky', 'Red wine']);

  navigation.params = new URLSearchParams(params);
  rerender(shop());
  await flushShopFetch();

  const [input, init] = fetchProducts.mock.calls[1];
  expect(new URL(String(input)).searchParams.get(key)).toBe(value);
  expect(new Headers(init?.headers).has('x-shop-interests')).toBe(false);
  expect(names()).toEqual(['Red wine', 'Scotch whisky']);
});
