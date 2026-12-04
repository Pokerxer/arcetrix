import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import PlacementBanner from './PlacementBanner';
import { requestBannerDevice } from '@/lib/banner-request';

vi.mock('@/lib/gtag', () => ({ gtagEvent: vi.fn() }));
vi.mock('@/lib/fetchWithAuth', () => ({ fetchWithAuth: (...args: Parameters<typeof fetch>) => fetch(...args) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const campaign = {
  _id: 'fixture-campaign',
  title: 'Wine delivery',
  ctaText: 'Explore wine',
  ctaLink: '/shop?type=wine',
  image: { url: 'https://example.com/banner.jpg' },
  mobileImage: { url: 'https://example.com/mobile.jpg' },
};

test('top-right places the overlay in the right corner without intercepting the artwork link', () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetch);
  render(<PlacementBanner placement="category_top" initialBannersComplete
    initialBanners={[{ ...campaign, contentPosition: 'top-right', textAlignment: 'left', imageFit: 'contain' }]} />);
  const heading = screen.getByRole('heading', { name: campaign.title });
  expect(heading.parentElement?.classList.contains('text-left')).toBe(true);
  expect(heading.parentElement?.parentElement?.classList.contains('justify-start')).toBe(true);
  expect(heading.parentElement?.parentElement?.classList.contains('items-end')).toBe(true);
  expect(heading.parentElement?.parentElement?.classList.contains('pointer-events-none')).toBe(true);
  expect(screen.getByRole('img').classList.contains('object-contain')).toBe(true);
  expect(screen.getByRole('img').previousElementSibling?.getAttribute('srcset')).toBe(campaign.mobileImage.url);
  const artworkLink = screen.getByRole('link', { name: campaign.title });
  const cta = screen.getByRole('link', { name: campaign.ctaText });
  expect(artworkLink.getAttribute('href')).toBe(campaign.ctaLink);
  expect(cta.classList.contains('pointer-events-auto')).toBe(true);
  fireEvent.click(artworkLink, { ctrlKey: true });
  expect(fetch).toHaveBeenCalledWith('/api/banners/fixture-campaign/click', expect.objectContaining({ keepalive: true }));
});

test('limited slots request the mobile audience and track only their rendered campaign', async () => {
  vi.stubGlobal('innerWidth', 390);
  const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({
    data: [campaign, { ...campaign, _id: 'not-rendered' }],
  })));
  vi.stubGlobal('fetch', fetch);
  render(<PlacementBanner variant="footer" placement="footer" />);
  expect(await screen.findByRole('heading', { name: campaign.title })).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith('/api/banners/placement/footer?limit=1&device=mobile', expect.any(Object));
  await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/banners/fixture-campaign/impression', expect.any(Object)));
  expect(fetch.mock.calls.some(([url]) => String(url).includes('not-rendered'))).toBe(false);
});

test('requested device uses explicit viewport hints before the User-Agent', () => {
  expect(requestBannerDevice(new Headers({ 'sec-ch-viewport-width': '820', 'user-agent': 'iPhone' }))).toBe('tablet');
  expect(requestBannerDevice(new Headers({ 'user-agent': 'Android tablet' }))).toBe('tablet');
  expect(requestBannerDevice(new Headers({ 'user-agent': 'Android Mobile' }))).toBe('mobile');
  expect(requestBannerDevice(new Headers())).toBeUndefined();
});

test('a banner without a destination does not render fake image or button links', () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  render(<PlacementBanner variant="compact" placement="checkout" initialBannersComplete
    initialBanners={[{ ...campaign, ctaLink: '#' }]} />);
  expect(screen.queryByRole('link')).toBeNull();
});
