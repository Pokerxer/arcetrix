// client/apps/platform/src/components/Product/Detail/TrustStrip.test.tsx
// Audit item 11: the PDP trust strip must only make claims backed by real
// pages/data — seller name from the selected offer, policy links that exist,
// a verified-purchase count from the public reviews endpoint (never invented),
// and OPay only when the same availability probe checkout uses says "enabled".
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import TrustStrip from './TrustStrip';

const reviewCountResponse = (total: number) => ({
  ok: true,
  json: () => Promise.resolve({
    success: true,
    data: { pagination: { total }, verifiedPurchaseSummary: { averageRating: 4.2 }, reviews: [] },
  }),
});

const opayResponse = (enabled: boolean) => ({
  ok: true,
  json: () => Promise.resolve({ enabled }),
});

const notFound = () => ({ ok: false, json: () => Promise.resolve({}) });

/** Route each fetch to a stubbed reply by URL, like the real API would. */
const stubFetch = ({ verifiedTotal, opayEnabled }: { verifiedTotal?: number; opayEnabled?: boolean }) => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/reviews?verified=true')) {
      return Promise.resolve(verifiedTotal === undefined ? notFound() : reviewCountResponse(verifiedTotal));
    }
    if (url.includes('/opay/availability')) {
      return Promise.resolve(opayEnabled === undefined ? notFound() : opayResponse(opayEnabled));
    }
    return Promise.resolve(notFound());
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TrustStrip', () => {
  it('identifies the seller behind the selected offer', () => {
    stubFetch({ verifiedTotal: 0, opayEnabled: false });
    render(<TrustStrip productId="p1" sellerName="Seller A" />);
    expect(screen.getByText(/Sold by/)).toBeTruthy();
    expect(screen.getByText('Seller A')).toBeTruthy();
  });

  it('links to the real policy pages', () => {
    stubFetch({ verifiedTotal: 0, opayEnabled: false });
    render(<TrustStrip productId="p1" sellerName="Seller A" onViewReviews={() => {}} />);
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/authenticity-guarantee');
    expect(hrefs).toContain('/returns');
    expect(hrefs).toContain('/shipping-info');
    expect(hrefs).toContain('/faqs#payments');
    // The WhatsApp number matches the fallback the FAQ/returns pages publish.
    const whatsapp = screen.getAllByRole('link').find((a) => a.getAttribute('href')?.startsWith('https://wa.me/'));
    expect(whatsapp?.getAttribute('href')).toContain('https://wa.me/2347048004020');
    expect(whatsapp?.getAttribute('rel')).toContain('noopener');
  });

  it('shows the verified-purchase count from the public reviews endpoint and opens the reviews tab', async () => {
    stubFetch({ verifiedTotal: 12, opayEnabled: false });
    const onViewReviews = vi.fn();
    render(<TrustStrip productId="p1" sellerName="Seller A" onViewReviews={onViewReviews} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /12 verified-purchase reviews · 4\.2★/ })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /12 verified-purchase reviews/ }));
    expect(onViewReviews).toHaveBeenCalledTimes(1);
  });

  it('hides the verified-reviews line when the product has none (count never invented)', async () => {
    stubFetch({ verifiedTotal: 0, opayEnabled: false });
    render(<TrustStrip productId="p1" sellerName="Seller A" onViewReviews={() => {}} />);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /verified-purchase/ })).toBeNull();
    });
  });

  it('hides the verified-reviews line when the endpoint fails', async () => {
    stubFetch({ opayEnabled: false });
    render(<TrustStrip productId="p1" sellerName="Seller A" onViewReviews={() => {}} />);
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /verified-purchase/ })).toBeNull();
    });
  });

  it('lists OPay only when its live availability probe answers enabled (same probe as checkout)', async () => {
    stubFetch({ verifiedTotal: 3, opayEnabled: true });
    render(<TrustStrip productId="p1" sellerName="Seller A" />);
    const paymentPill = screen.getByText(/Secure payment/);
    await waitFor(() => expect(paymentPill.textContent).toContain('OPay'));
    expect(paymentPill.textContent).toContain('Korapay');
    expect(paymentPill.textContent).toContain('Stripe');
  });

  it('keeps Korapay and Stripe when OPay is unavailable', async () => {
    stubFetch({ verifiedTotal: 0, opayEnabled: false });
    render(<TrustStrip productId="p1" sellerName="Seller A" />);
    await waitFor(() => {
      const paymentPill = screen.getByText(/Secure payment/);
      expect(paymentPill.textContent).not.toContain('OPay');
      expect(paymentPill.textContent).toContain('Korapay');
      expect(paymentPill.textContent).toContain('Stripe');
    });
  });
});
