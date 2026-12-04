import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProcurementProvider, useProcurement } from './ProcurementContext';
import { AddToProcurement, ProcurementCount } from '@/components/Procurement/ProcurementActions';

const auth = vi.hoisted(() => ({ user: { _id: 'buyer' }, isAuthenticated: true }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({ usePathname: () => '/shop' }));
vi.mock('@/app/business/_components/business-api', () => ({
  businessFetch: async () => [
    { _id: 'first', status: 'approved', membershipRole: 'owner' },
    { _id: 'second', status: 'approved', membershipRole: 'owner' },
    { _id: 'readonly', status: 'approved', membershipRole: 'viewer' },
  ],
  createHref: (id: string) => `/business/requests/create?organization=${id}`,
}));

afterEach(() => { cleanup(); localStorage.clear(); });
const line = { product: '571000000000000000000001', name: 'Sparkling Water', unit: 'bottle', quantity: 2 };

function Fixture() {
  const procurement = useProcurement();
  if (!procurement.organization) return <p>Personal shopping</p>;
  return <>
    <p>{procurement.organization._id}: {procurement.items.map(item => item.quantity).join(',')}</p>
    <button onClick={() => procurement.addItems([line])}>Add</button>
    <button onClick={() => procurement.addItems([line, line], 'copy')}>Copy</button>
    <button onClick={() => procurement.selectOrganization('first')}>First</button>
    <button onClick={() => procurement.selectOrganization('second')}>Second</button>
    <button onClick={() => procurement.selectOrganization('readonly')}>Read only</button>
  </>;
}

it('persists staged products by signed-in organisation and a repeated cart copy does not double quantities', async () => {
  const view = render(<ProcurementProvider marketplace><Fixture /></ProcurementProvider>);
  await screen.findByText('first:');
  fireEvent.click(screen.getByText('Add'));
  fireEvent.click(screen.getByText('Copy'));
  fireEvent.click(screen.getByText('Copy'));
  expect(screen.getByText('first: 4')).toBeTruthy();
  fireEvent.click(screen.getByText('Read only'));
  expect(screen.getByText('first: 4')).toBeTruthy();
  fireEvent.click(screen.getByText('Second'));
  expect(screen.getByText('second:')).toBeTruthy();
  fireEvent.click(screen.getByText('First'));
  expect(screen.getByText('first: 4')).toBeTruthy();
  view.unmount();
  render(<ProcurementProvider marketplace><Fixture /></ProcurementProvider>);
  expect(await screen.findByText('first: 4')).toBeTruthy();
});

it('does not enable procurement on a tenant storefront', () => {
  render(<ProcurementProvider marketplace={false}><Fixture /></ProcurementProvider>);
  expect(screen.getByText('Personal shopping')).toBeTruthy();
});

it('shows the inline list link and keeps the header count scoped to distinct products', async () => {
  render(<ProcurementProvider marketplace><ProcurementCount /><AddToProcurement line={line} compact /></ProcurementProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Add to procurement' }));
  expect(screen.getByRole('link', { name: 'View procurement list, 2 of Sparkling Water added' }).getAttribute('href'))
    .toBe('/business/requests/create?organization=first&import=procurement');
  fireEvent.click(screen.getByRole('button', { name: 'Add more Sparkling Water to procurement' }));
  expect(screen.getByRole('link', { name: 'View procurement list, 4 of Sparkling Water added' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Procurement list, 1 line' })).toBeTruthy();
});
