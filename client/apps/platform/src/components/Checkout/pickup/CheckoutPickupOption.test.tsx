import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

let cart = [{ selectedSubProductId: 'sp1', selectedSizeId: 'sz1', quantity: 2 }];
vi.mock('@/context/CartContext', () => ({ useCart: () => ({ cartState: { cartArray: cart }, cartStatus: 'loaded' }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('@/context/TenantContext', () => ({ useTenant: () => ({ tenant: null, isMainSite: true }) }));

const eligibility = vi.fn();
const reserve = vi.fn();
vi.mock('./pickupApi', () => ({
  pickupApi: { eligibility: (...a: unknown[]) => eligibility(...a), reserve: (...a: unknown[]) => reserve(...a) },
  PickupApiError: class extends Error {},
}));

import CheckoutPickupOption from './CheckoutPickupOption';

const flush = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(500); }); };

describe('CheckoutPickupOption (C1)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    cart = [{ selectedSubProductId: 'sp1', selectedSizeId: 'sz1', quantity: 2 }];
    eligibility.mockReset(); reserve.mockReset(); push.mockReset();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllEnvs(); });

  it('renders nothing and makes no request when the flag is off', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', '');
    const { container } = render(<CheckoutPickupOption />);
    await flush();
    expect(container.innerHTML).toBe('');
    expect(eligibility).not.toHaveBeenCalled();
  });

  it('renders nothing when no branch qualifies', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', 'true');
    eligibility.mockResolvedValue({ eligible: false, branches: [], ineligibleItems: [{ index: 0, reason: 'not_approved' }] });
    const { container } = render(<CheckoutPickupOption />);
    await flush();
    expect(eligibility).toHaveBeenCalledWith([{ subProductId: 'sp1', sizeId: 'sz1', packQty: 1, quantity: 2 }], expect.anything());
    expect(container.innerHTML).toBe('');
  });

  it('renders nothing when the eligibility call fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', 'true');
    eligibility.mockRejectedValue(new Error('404'));
    const { container } = render(<CheckoutPickupOption />);
    await flush();
    expect(container.innerHTML).toBe('');
  });

  it('offers branches and reserves without any payment, then opens the reservation', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', 'true');
    eligibility.mockResolvedValue({ eligible: true, ineligibleItems: [], branches: [
      { tenantId: 't1', shopId: 's1', tenantName: 'Harbourline Wines', name: 'Wuse 2', address: '14 Fictional Close', hours: 'Mon–Sat 10–19', totalMinor: 4_000_000 },
      { tenantId: 't1', shopId: 's2', tenantName: 'Harbourline Wines', name: 'Garki', address: null, hours: null, totalMinor: 3_900_000 },
    ] });
    reserve.mockResolvedValue({ id: 'r1' });
    render(<CheckoutPickupOption />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /reserve & inspect at a branch/i }));
    expect(screen.getByText('Nothing to pay now.')).toBeTruthy();
    expect(screen.getByText(/14 Fictional Close/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('radio')[1]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /reserve for pickup/i })); });
    expect(reserve).toHaveBeenCalledWith({ tenantId: 't1', shopId: 's2', items: [{ subProductId: 'sp1', sizeId: 'sz1', packQty: 1, quantity: 2 }] });
    expect(push).toHaveBeenCalledWith('/my-account/pickup/r1');
  });

  it('does not ask when a cart line has no size id', async () => {
    vi.stubEnv('NEXT_PUBLIC_PICKUP_ENABLED', 'true');
    cart = [{ selectedSubProductId: 'sp1', selectedSizeId: '', quantity: 1 }];
    const { container } = render(<CheckoutPickupOption />);
    await flush();
    expect(eligibility).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe('');
  });
});
