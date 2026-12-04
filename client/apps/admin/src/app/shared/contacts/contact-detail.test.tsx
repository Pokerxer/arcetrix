// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { Contact } from '@/services/contact.service';
import ContactDetail from './contact-detail';

const api = vi.hoisted(() => ({
  getContact: vi.fn(),
  getContacts: vi.fn(),
  updateContact: vi.fn(),
}));
vi.mock('@/services/contact.service', () => ({ contactService: api }));
vi.mock('@/services/pricelist.service', () => ({ pricelistService: { list: vi.fn(async () => ({ data: {} })) } }));
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { token: 'token', role: 'admin' } }, status: 'authenticated' }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const contact: Contact = {
  _id: 'customer-id',
  key: 'platform:customer-id',
  source: 'platform',
  ids: { platform: 'customer-id' },
  firstName: 'Ada',
  lastName: 'Obi',
  email: 'ada@example.com',
  phone: '08012345678',
  avatar: '',
  status: 'active',
  notes: '',
  walletBalance: 0,
  loyaltyPoints: 15,
  totalOrders: 1,
  totalSpent: 9000,
  pricelist: null,
  createdAt: '2026-11-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getContact.mockResolvedValue({ data: { contact } });
  api.getContacts.mockResolvedValue({ data: { contacts: [contact] } });
});

test('edits and saves marketplace identity details through the Contacts record', async () => {
  const changes = { firstName: 'Adaeze', email: 'adaeze@example.com', phone: '+234 801 234 5678' };
  api.updateContact.mockResolvedValue({ data: { contact: { ...contact, ...changes } } });

  render(<ContactDetail contactKey={contact.key} />);
  const firstName = await screen.findByRole('textbox', { name: 'First name' });
  fireEvent.change(firstName, { target: { value: changes.firstName } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: changes.email } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Phone' }), { target: { value: changes.phone } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => expect(api.updateContact).toHaveBeenCalledWith(contact.key, changes, 'token'));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());
});
