import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BusinessApplication from './BusinessApplication';

const { businessFetch, replace } = vi.hoisted(() => ({ businessFetch: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Test Buyer', email: 'test@example.com', phone: '08000000000' } }) }));
vi.mock('./business-api', async (original) => ({ ...await original<typeof import('./business-api')>(), businessFetch }));

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('shows the submitted organisation and lets the buyer prepare its first quote request', async () => {
  const draft = { _id: 'business-id', status: 'draft', registeredName: 'Test Hotel', membershipRole: 'owner' };
  businessFetch.mockResolvedValueOnce(draft).mockResolvedValueOnce({ ...draft, status: 'pending_verification' });
  render(<BusinessApplication />);
  fireEvent.change(screen.getByLabelText('Registered business name'), { target: { value: 'Test Hotel' } });
  fireEvent.change(screen.getByLabelText('Business category'), { target: { value: 'Hotels and resorts' } });
  fireEvent.change(screen.getByLabelText('Business address'), { target: { value: '25 Test Road' } });
  fireEvent.change(screen.getByLabelText('State'), { target: { value: 'FCT' } });
  fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Abuja' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit application' }));
  await screen.findByRole('heading', { name: 'Application submitted' });
  expect(screen.getByRole('link', { name: 'Prepare a quote request' }).getAttribute('href')).toBe('/business/requests/create?organization=business-id');
  expect(businessFetch.mock.calls.map(([path]) => path)).toEqual(['/organizations', '/organizations/business-id/submit']);
});
