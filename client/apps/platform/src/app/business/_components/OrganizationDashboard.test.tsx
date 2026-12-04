import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import OrganizationDashboard from './OrganizationDashboard';
import type { Organization } from './business-types';

vi.mock('./BusinessTeam', () => ({ default: () => null }));
vi.mock('@/context/ProcurementContext', () => ({ useProcurement: () => ({ organization: { _id: 'hotel-1' }, organizations: [{ _id: 'hotel-1' }], items: [{}, {}], selectOrganization: vi.fn() }) }));
vi.mock('./useBusinessData', () => ({
  useBusinessData: (path: string) => ({
    data: path.endsWith('/overview') ? {
      requestCounts: { draft: 3, out_for_delivery: 2, completed: 8 },
      activeRequests: 2,
      deliveries: { total: 2, items: [
        { _id: 'delivery-request', title: 'Lobby bar delivery', status: 'out_for_delivery', deliveryDate: '2026-12-04' },
      ] },
      actions: {
        quotes: { total: 1, items: [{ quote: 'current-quote', request: 'quote-request', title: 'Bar opening quote', amount: 20000, validUntil: '2026-12-04' }] },
        payments: { total: 1, items: [{ quote: 'accepted-quote', request: 'deposit-request', title: 'December restock', amount: 15000 }] },
      },
      savedLists: 1,
      orders: { active: 1, completed: 0, totalPurchases: 0 },
    } : path === '/membership-tiers' ? [] : path.includes('status=draft') ? [{ _id: 'draft-request', title: 'Stock list draft', status: 'draft' }] : [
      { _id: 'first-request', title: 'Summer hotel restock', status: 'quotation_sent' },
    ],
    error: undefined,
    loading: false,
  }),
}));

const organization: Organization = {
  _id: 'hotel-1',
  registeredName: 'Island Hotel',
  category: 'hospitality',
  contactName: 'Ada',
  status: 'approved',
  tier: 'business',
  membershipRole: 'owner',
  address: '',
  phone: '',
  email: '',
  city: '',
  state: '',
};

afterEach(cleanup);

it('links the current quote and balance directly to their organization-scoped quotation versions', () => {
  render(<OrganizationDashboard organization={organization} />);
  const actions = within(screen.getByRole('region', { name: 'Quotes and payments' }));
  expect(actions.getByRole('link', { name: /Bar opening quote.*Valid until/ }).getAttribute('href')).toBe('/business/requests/quote-request?organization=hotel-1&quote=current-quote#business-quotations');
  expect(actions.getByRole('link', { name: /December restock.*15,000.*outstanding/ }).getAttribute('href')).toBe('/business/requests/deposit-request?organization=hotel-1&quote=accepted-quote#business-quotations');
  expect(screen.getByRole('link', { name: /Summer hotel restock/ }).getAttribute('href')).toBe('/business/requests/first-request?organization=hotel-1');
  expect(screen.getByRole('link', { name: 'View saved lists' }).getAttribute('href')).toBe('/business/requests?organization=hotel-1&template=true');
});

it('offers draft continuation to an organization awaiting approval', () => {
  render(<OrganizationDashboard organization={{ ...organization, status: 'draft' }} />);
  expect(screen.getByRole('link', { name: 'Continue application' }).getAttribute('href')).toBe('/business/register?organization=hotel-1');
  expect(screen.queryByRole('link', { name: 'New procurement request' })).toBeNull();
});

it('exposes the current procurement count, upload and resumable draft with scoped delivery links', () => {
  render(<OrganizationDashboard organization={organization} />);
  expect(screen.getByRole('link', { name: /Procurement list.*2 items/ }).getAttribute('href')).toBe('/business/requests/create?organization=hotel-1&import=procurement');
  expect(screen.getByRole('link', { name: /Upload Purchasing List/ }).getAttribute('href')).toBe('/business/requests/create?organization=hotel-1#procurement-upload');
  expect(screen.getByRole('link', { name: /Resume draft.*Stock list draft/ }).getAttribute('href')).toBe('/business/requests/draft-request?organization=hotel-1');
  expect(screen.getByRole('link', { name: /Active requests.*2/ }).getAttribute('href')).toBe('/business/requests?organization=hotel-1&stage=active');
  expect(screen.getByRole('link', { name: 'View all 3 drafts' }).getAttribute('href')).toBe('/business/requests?organization=hotel-1&stage=drafts');
  expect(screen.getByRole('link', { name: /Lobby bar delivery.*Requested for.*Out for delivery/ }).getAttribute('href')).toBe('/business/requests/delivery-request?organization=hotel-1#request-progress');
  expect(screen.getByRole('link', { name: 'View deliveries' }).getAttribute('href')).toBe('/business/requests?organization=hotel-1&stage=deliveries');
});
