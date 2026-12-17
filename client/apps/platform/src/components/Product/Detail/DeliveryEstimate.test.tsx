import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DeliveryEstimate from '@/components/Checkout/DeliveryEstimate';
import DeliveryEta from '@/components/Checkout/DeliveryEta';
import type { DeliveryEstimateItem } from '@/lib/api';

const item = { subProductId: 'seller-a-listing', sizeId: '70cl-id', quantity: 1 };

function quote(fee: number, daysMin: number, daysMax: number, origins: Array<'local' | 'interstate'> = []) {
  return Response.json({
    success: true,
    data: {
      freeDeliveryThreshold: 10_000_000,
      fulfilledBy: origins.map(items => ({ items })),
      options: [
        { type: 'pickup', fee: 2500, daysMin: 2, daysMax: 3, eta: '2–3 days', checkoutAvailable: false },
        { type: 'doorstep', fee, daysMin, daysMax, eta: `${daysMin}–${daysMax} days` },
      ],
    },
  });
}

const chooseState = (value: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Delivery' }), { target: { value } });
const chooseLagos = () => chooseState('Lagos');
const chooseLga = (value: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Delivery area (LGA)' }), { target: { value } });

function mockShipping(estimate: typeof fetch, timing?: () => Response) {
  const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/lgas')) {
      const state = url.searchParams.get('state');
      const areas = state === 'Federal Capital Territory' ? ['Abuja Municipal'] : state === 'Lagos' ? ['Epe', 'Ikeja'] : ['Abeokuta South'];
      return Response.json({ success: true, data: areas });
    }
    if (url.pathname.endsWith('/calculate') && timing) return timing();
    return estimate(input, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function finishDebounce() {
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
}

beforeEach(() => {
  vi.useFakeTimers();
  // Friday. The quote counts business days and crosses a weekend.
  vi.setSystemTime(new Date('2026-12-04T10:30:00Z'));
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
    mockShipping(async () => quote(7000, 3, 5));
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

  it('quotes the selected area and clears it when the state changes', async () => {
    const estimate = vi.fn<typeof fetch>(async (_, init) => JSON.parse(String(init?.body)).destination.lga === 'Epe'
      ? quote(8500, 4, 6) : quote(7000, 3, 5));
    mockShipping(estimate);
    render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    await finishDebounce();
    expect(screen.getByText('₦7,000')).toBeTruthy();

    chooseLga('Epe');
    expect(screen.queryByText('₦7,000')).toBeNull();
    await finishDebounce();
    const doorstep = within(screen.getByRole('group', { name: 'Doorstep delivery' }));
    expect(doorstep.getByText('₦8,500')).toBeTruthy();
    expect(doorstep.getByText(/Thu, 10 Dec.*Mon, 14 Dec/)).toBeTruthy();

    chooseState('Ogun');
    expect(screen.queryByText('₦8,500')).toBeNull();
    await finishDebounce();
    expect(screen.queryByRole('option', { name: 'Epe' })).toBeNull();
    expect(estimate.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { items: [item], destination: { state: 'Lagos' } },
      { items: [item], destination: { state: 'Lagos', lga: 'Epe' } },
      { items: [item], destination: { state: 'Ogun' } },
    ]);
  });

  it.each([
    { name: 'local before the cutoff', origins: ['local'], timing: [0, 0], sameDay: true },
    { name: 'local after the cutoff', origins: ['local'], timing: [1, 2], sameDay: false },
    { name: 'mixed-origin before the cutoff', origins: ['local', 'interstate'], timing: [0, 0], sameDay: false },
  ] as const)('shows the server-backed ETA for an Abuja order that is $name', async ({ origins, timing, sameDay }) => {
    const fetchMock = mockShipping(async () => quote(3000, 1, 2, [...origins]), () => Response.json({
      success: true, data: { fee: 2500, deliveryDaysMin: timing[0], deliveryDaysMax: timing[1] },
    }));
    render(<DeliveryEstimate items={[item]} />);
    chooseState('Abuja (FCT)');
    await finishDebounce();
    expect(screen.queryByText(/same-day/i)).toBeNull();

    chooseLga('Abuja Municipal');
    await finishDebounce();
    const doorstep = within(screen.getByRole('group', { name: 'Doorstep delivery' }));
    expect(doorstep.getByText('₦3,000')).toBeTruthy();
    expect(doorstep.getByText(sameDay ? /Same-day estimate.*Fri, 4 Dec/ : /Mon, 7 Dec.*Tue, 8 Dec/)).toBeTruthy();
    expect(doorstep.queryByText('₦2,500')).toBeNull();
    const timingRequests = fetchMock.mock.calls.map(([input]) => new URL(String(input))).filter(url => url.pathname.endsWith('/calculate'));
    expect(timingRequests.map(url => [...url.searchParams.entries()])).toEqual(origins.length === 1 ? [[
      ['state', 'Abuja (FCT)'], ['lga', 'Abuja Municipal'], ['checkout', 'true'],
    ]] : []);
  });

  it('re-quotes the selected variant and quantities and ignores an older response', async () => {
    let resolveOldQuote!: (response: Response) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => new Promise<Response>(resolve => { resolveOldQuote = resolve; }))
      .mockImplementationOnce(async () => quote(9000, 4, 6));
    mockShipping(fetchMock);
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
    mockShipping(fetchMock);
    const { rerender } = render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    rerender(<DeliveryEstimate items={[item, { ...item, subProductId: 'legacy-listing', sizeId: null }]} />);
    await finishDebounce();

    expect(screen.getByText(/delivery will be calculated at checkout/i)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the arrival dates when doorstep delivery is free', async () => {
    mockShipping(async () => quote(0, 3, 5));
    render(<DeliveryEstimate items={[item]} />);
    chooseLagos();
    await finishDebounce();

    const doorstep = within(screen.getByRole('group', { name: 'Doorstep delivery' }));
    expect(doorstep.getByText('Free')).toBeTruthy();
    expect(doorstep.getByText(/Wed, 9 Dec.*Fri, 11 Dec/)).toBeTruthy();
  });

  it('lets a guest retry when the estimate is unavailable', async () => {
    mockShipping(vi.fn()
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
  it('uses the Nigerian calendar date for a server-confirmed same-day quote', () => {
    vi.setSystemTime(new Date('2026-12-04T23:30:00Z'));
    render(<DeliveryEta daysMin={0} daysMax={0} />);
    expect(screen.getByText('Same-day delivery').parentElement?.textContent).toContain('Sat, 5 Dec');
  });

  it('shows a single arrival date for a one-business-day quote', () => {
    render(<DeliveryEta daysMin={1} daysMax={1} />);
    expect(screen.getByText('Mon, 7 Dec')).toBeTruthy();
  });

  it('uses destination timing copy when the quote lacks delivery days', () => {
    render(<DeliveryEta fallback="Timing depends on your destination." />);
    expect(screen.getByText('Timing depends on your destination.')).toBeTruthy();
  });
});
