import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DeliveryEstimate from '@/components/Checkout/DeliveryEstimate';
import DeliveryEta from '@/components/Checkout/DeliveryEta';
import type { DeliveryEstimateItem } from '@/lib/api';

const item = { subProductId: 'seller-a-listing', sizeId: '70cl-id', quantity: 1 };

function quote(fee: number, daysMin: number, daysMax: number) {
  return Response.json({
    success: true,
    data: {
      freeDeliveryThreshold: 10_000_000,
      options: [
        { type: 'pickup', fee: 2500, daysMin: 2, daysMax: 3, eta: '2–3 days', checkoutAvailable: false },
        { type: 'doorstep', fee, daysMin, daysMax, eta: `${daysMin}–${daysMax} days` },
      ],
    },
  });
}

const chooseLagos = () => fireEvent.change(screen.getByRole('combobox', { name: 'Delivery' }), { target: { value: 'Lagos' } });

async function finishDebounce() {
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
}

beforeEach(() => {
  vi.useFakeTimers();
  // Friday. The quote counts business days and crosses a weekend.
  vi.setSystemTime(new Date(2026, 11, 4, 12));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('DeliveryEstimate on product and cart pages', () => {
  it('explains that delivery depends on the address before requesting a quote', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<DeliveryEstimate items={[item]} />);

    expect(screen.getByText(/price and timing depend on your address/i)).toBeTruthy();
    expect(screen.queryByText(/₦|doorstep|park collection/i)).toBeNull();
    await finishDebounce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows separate doorstep and informational park prices and dates', async () => {
    vi.stubGlobal('fetch', async () => quote(7000, 3, 5));
    render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    await finishDebounce();

    const doorstep = within(screen.getByRole('group', { name: 'Doorstep delivery' }));
    expect(doorstep.getByText('₦7,000')).toBeTruthy();
    expect(doorstep.getByText(/Wed, 9 Dec.*Fri, 11 Dec/)).toBeTruthy();
    expect(doorstep.getByText(/confirm.*full address.*checkout/i)).toBeTruthy();

    const park = within(screen.getByRole('group', { name: 'Park collection estimate' }));
    expect(park.getByText('₦2,500')).toBeTruthy();
    expect(park.getByText(/Tue, 8 Dec.*Wed, 9 Dec/)).toBeTruthy();
    expect(park.getByText(/unavailable at checkout/i)).toBeTruthy();
    expect(park.queryByRole('button')).toBeNull();
    expect(park.queryByRole('radio')).toBeNull();
  });

  it('re-quotes the selected variant and quantities and ignores an older response', async () => {
    let resolveOldQuote!: (response: Response) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>(resolve => { resolveOldQuote = resolve; }))
      .mockImplementationOnce(async () => quote(9000, 4, 6));
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    await finishDebounce();

    const cartItems: DeliveryEstimateItem[] = [
      { subProductId: 'seller-b-listing', sizeId: '20cl-id', quantity: 2 },
      { subProductId: 'seller-c-listing', sizeId: 'another-size-id', quantity: 1 },
    ];
    rerender(<DeliveryEstimate items={cartItems} />);
    expect(screen.getByRole('status').textContent).toContain('Checking delivery options');
    await finishDebounce();

    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([
      { items: [item], destination: { state: 'Lagos' } },
      { items: cartItems, destination: { state: 'Lagos' } },
    ]);
    await act(async () => resolveOldQuote(quote(7000, 3, 5)));
    expect(screen.getByText('₦9,000')).toBeTruthy();
    expect(screen.queryByText('₦7,000')).toBeNull();
  });

  it('withholds estimates when a cart line has no selected size', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    rerender(<DeliveryEstimate items={[item, { ...item, subProductId: 'legacy-listing', sizeId: null }]} />);
    await finishDebounce();

    expect(screen.getByText(/delivery will be calculated at checkout/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the arrival dates when doorstep delivery is free', async () => {
    vi.stubGlobal('fetch', async () => quote(0, 3, 5));
    render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    await finishDebounce();

    const doorstep = within(screen.getByRole('group', { name: 'Doorstep delivery' }));
    expect(doorstep.getByText('Free')).toBeTruthy();
    expect(doorstep.getByText(/Wed, 9 Dec.*Fri, 11 Dec/)).toBeTruthy();
  });

  it('lets a guest retry when the estimate is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockImplementationOnce(async () => quote(7000, 3, 5)));
    render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    await finishDebounce();

    expect(screen.getByRole('alert').textContent).toContain('Could not load a delivery estimate');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await finishDebounce();
    expect(screen.getByText('₦7,000')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('DeliveryEta at checkout', () => {
  it('shows a single arrival date for a one-business-day quote', () => {
    render(<DeliveryEta daysMin={1} daysMax={1} />);
    expect(screen.getByText('Mon, 7 Dec')).toBeTruthy();
  });

  it('uses destination timing copy when the quote lacks delivery days', () => {
    render(<DeliveryEta daysMin={0} daysMax={0} fallback="Timing depends on your destination." />);
    expect(screen.getByText('Timing depends on your destination.')).toBeTruthy();
  });
});
