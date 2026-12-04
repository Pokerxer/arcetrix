import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { businessReturnPath } from '@/lib/business-return-path';
import BusinessRequests from './BusinessRequests';

const { replace, push, businessFetch, businessFetchResponse, state } = vi.hoisted(() => ({
  replace: vi.fn(), push: vi.fn(), businessFetch: vi.fn(), businessFetchResponse: vi.fn(),
  state: { search: '' },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => new URLSearchParams(state.search),
}));
vi.mock('./business-api', async original => ({
  ...await original<typeof import('./business-api')>(), businessFetch, businessFetchResponse,
}));

afterEach(() => { cleanup(); vi.resetAllMocks(); state.search = ''; });

it('limits the request list to the selected organisation and preserves server pagination and filters', async () => {
  state.search = 'organization=hotel&status=quotation_sent&page=2';
  businessFetch.mockResolvedValue([
    { _id: 'other', registeredName: 'Other business', status: 'approved' },
    { _id: 'hotel', registeredName: 'Test Hotel', status: 'approved', membershipRole: 'owner' },
  ]);
  businessFetchResponse.mockResolvedValue({
    data: [{ _id: 'r1', title: 'December drinks', status: 'quotation_sent' }],
    pagination: { page: 2, limit: 20, total: 43 },
  });
  render(<BusinessRequests />);
  expect((await screen.findByRole('link', { name: 'December drinks' })).getAttribute('href')).toBe('/business/requests/r1?organization=hotel');
  expect(businessFetchResponse.mock.calls[0][0]).toContain('/organizations/hotel/requests?page=2');
  expect(businessFetchResponse.mock.calls[0][0]).toContain('status=quotation_sent');
  expect(screen.getByText('Page 2 of 3')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(replace).toHaveBeenCalledWith('/business/requests?organization=hotel&status=quotation_sent&page=3', { scroll: false });
  fireEvent.click(screen.getByRole('button', { name: 'Saved lists' }));
  expect(replace).toHaveBeenLastCalledWith('/business/requests?organization=hotel&template=true', { scroll: false });
});

it('preserves relevant Business routes through login and canonicalizes the dashboard alias', () => {
  const organization = '0123456789abcdef01234567';
  expect(businessReturnPath(`/business/requests?organization=${organization}&template=true`)).toBe(`/business/requests?organization=${organization}&template=true`);
  expect(businessReturnPath(`/business/requests?organization=${organization}&stage=payments`)).toBe(`/business/requests?organization=${organization}&stage=payments`);
  expect(businessReturnPath(`/business/dashboards?organization=${organization}&next=%2Fshop`)).toBe(`/business/dashboard?organization=${organization}`);
  expect(businessReturnPath('/business/requests/%2e%2e')).toBeNull();
});

it('offers the grouped payment filter and links directly to payment details', async () => {
  state.search = 'organization=hotel&stage=payments';
  businessFetch.mockResolvedValue([{ _id: 'hotel', registeredName: 'Test Hotel', status: 'approved', membershipRole: 'owner' }]);
  businessFetchResponse.mockResolvedValue({
    data: [{ _id: 'payment-request', title: 'Hotel restock', status: 'partially_paid' }],
    pagination: { page: 1, limit: 20, total: 1 },
  });
  render(<BusinessRequests />);
  const action = await screen.findByRole('link', { name: 'View payment' });
  expect(action.getAttribute('href')).toBe('/business/requests/payment-request?organization=hotel#business-quotations');
  expect(screen.getByRole('button', { name: 'Payment due', pressed: true })).toBeTruthy();
  expect(businessFetchResponse.mock.calls[0][0]).toContain('stage=payments');
  fireEvent.click(screen.getByRole('button', { name: 'Deliveries' }));
  expect(replace).toHaveBeenLastCalledWith('/business/requests?organization=hotel&stage=deliveries', { scroll: false });
});
