import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import RequestBuilder from './RequestBuilder';
import type { Organization } from './business-types';

const { businessFetch, replace, useProcurement } = vi.hoisted(() => ({ businessFetch: vi.fn(), replace: vi.fn(), useProcurement: vi.fn(() => ({ items: [] } as object)) }));
vi.mock('@/context/ProcurementContext', () => ({ useProcurement }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('./business-api', async (original) => ({ ...await original<typeof import('./business-api')>(), businessFetch }));

const organization: Organization = {
  _id: 'company', registeredName: 'Test Hotel', category: 'Hotel', contactName: 'Contact',
  email: 'contact@example.invalid', phone: '08000000000', address: 'Test address',
  state: 'FCT', city: 'Abuja', status: 'approved', tier: 'business', membershipRole: 'owner',
};

afterEach(() => { cleanup(); vi.resetAllMocks(); useProcurement.mockReturnValue({ items: [] }); });

it('uploads a list from a new request and waits for review before adding suggested products', async () => {
  const path = '/organizations/company/requests';
  const draft = { _id: 'draft', title: 'Friday stock', status: 'draft', items: [] };
  const attachment = { _id: 'list', name: 'list.csv', contentType: 'text/csv', size: 20 };
  businessFetch.mockResolvedValueOnce(draft).mockResolvedValueOnce({ attachment, items: [{ name: 'Tonic', quantity: 4, unit: 'case' }] });
  render(<RequestBuilder organization={organization} />);
  fireEvent.change(screen.getByLabelText('Request title'), { target: { value: draft.title } });
  const file = new File(['Product,Qty\nTonic,4'], 'list.csv', { type: 'text/csv' });
  fireEvent.change(screen.getByLabelText('Upload procurement list'), { target: { files: [file] } });

  await screen.findByText('Extracted suggestions');
  expect(businessFetch.mock.calls[0][0]).toBe(path);
  expect(JSON.parse(businessFetch.mock.calls[0][1].body)).toEqual({ title: draft.title });
  expect(businessFetch.mock.calls[1][0]).toBe(`${path}/draft/attachments`);
  expect(businessFetch.mock.calls[1][1].body.get('file')).toBe(file);
  expect(screen.queryByLabelText('Product name')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Add suggestions to draft' }));
  await waitFor(() => expect((screen.getByLabelText('Product name') as HTMLInputElement).value).toBe('Tonic'));
  expect(businessFetch).toHaveBeenCalledTimes(2);
});

it('keeps staged shop items until the organisation draft saves successfully', async () => {
  const clearItems = vi.fn();
  useProcurement.mockReturnValue({
    organization, clearItems,
    items: [{ stagingId: 'shop-line', product: 'catalogue-id', name: 'Soda', quantity: 3, unit: 'case' }],
  });
  businessFetch.mockRejectedValueOnce(new Error('Network unavailable')).mockResolvedValueOnce({ _id: 'draft', status: 'draft' });
  render(<RequestBuilder organization={organization} />);
  fireEvent.change(screen.getByLabelText('Request title'), { target: { value: 'Venue supply' } });
  fireEvent.click(screen.getByRole('button', { name: 'Import products' }));
  fireEvent.click(screen.getByRole('button', { name: /^Save draft$/ }));
  await screen.findByRole('alert');
  expect(clearItems).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /^Save draft$/ }));
  await waitFor(() => expect(clearItems).toHaveBeenCalledWith(['shop-line']));
  const payload = JSON.parse(businessFetch.mock.calls[1][1].body);
  expect(payload.items[0]).toMatchObject({ product: 'catalogue-id', quantity: 3 });
  expect(payload.items[0]).not.toHaveProperty('stagingId');
});

it('shows the full product thumbnail and edits quantities from the procurement row', () => {
  render(<RequestBuilder organization={organization} initial={{
    _id: 'draft', title: 'Venue supply', status: 'draft',
    items: [{ _id: 'line', product: 'catalogue-id', name: 'Soda', quantity: 3, unit: 'case', image: 'https://example.invalid/soda.webp' }],
  }} />);
  const thumbnail = screen.getByRole('img', { name: 'Soda' });
  expect(thumbnail.getAttribute('src')).toBe('https://example.invalid/soda.webp');
  expect(thumbnail.className).toContain('object-contain');
  fireEvent.click(screen.getByRole('button', { name: 'Increase quantity for Soda' }));
  expect((screen.getByRole('spinbutton', { name: 'Quantity for Soda' }) as HTMLInputElement).value).toBe('4');
  fireEvent.error(thumbnail);
  expect(screen.getByRole('img', { name: 'No product image available' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Soda' }));
  expect(screen.queryByRole('spinbutton', { name: 'Quantity for Soda' })).toBeNull();
});

it('saves a draft without an address and uses a selected delivery location on quote submission', async () => {
  const path = '/organizations/company/requests/draft';
  const initial = {
    _id: 'draft', title: 'Weekly restock', status: 'draft', items: [], deliveryAddress: '',
    attachments: [{ _id: 'list', name: 'shopping-list.pdf', contentType: 'application/pdf', size: 20 }],
  };
  const onRefresh = vi.fn();
  businessFetch.mockResolvedValue(initial);
  render(<RequestBuilder organization={{ ...organization, deliveryLocations: ['Abuja warehouse'] }} initial={initial} onRefresh={onRefresh} />);

  const quote = screen.getByRole('button', { name: 'Request Best Price' });
  fireEvent.click(quote);
  expect((await screen.findByRole('alert')).textContent).toContain('Enter a delivery address');
  expect(document.activeElement).toBe(screen.getByLabelText('Delivery address'));
  expect(businessFetch).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await screen.findByText('Draft saved.');
  expect(JSON.parse(businessFetch.mock.calls[0][1].body).deliveryAddress).toBe('');

  fireEvent.change(screen.getByLabelText('Use a saved delivery location'), { target: { value: 'Abuja warehouse' } });
  expect(screen.getByRole('link', { name: 'Delivery address, complete' })).toBeTruthy();
  fireEvent.click(quote);
  await waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
  expect(JSON.parse(businessFetch.mock.calls[1][1].body).deliveryAddress).toBe('Abuja warehouse');
  expect(businessFetch.mock.calls[2][0]).toBe(`${path}/submit`);
});

it('processes a dropped file and saves the reviewed catalogue match with edited details', async () => {
  const draft = { _id: 'draft', title: 'Bar restock', status: 'draft', items: [] };
  const file = new File(['Product,Qty\nTonic,4'], 'list.csv', { type: 'text/csv' });
  businessFetch.mockResolvedValueOnce(draft).mockResolvedValueOnce({
    attachment: { _id: 'file', name: file.name, contentType: file.type, size: file.size },
    items: [{ name: 'Tonic', quantity: 4, unit: 'bottle', match: { status: 'possible', candidates: [{ name: 'Indian Tonic Water', product: 'tonic', image: 'https://example.invalid/tonic.png' }] } }],
  }).mockResolvedValueOnce(draft);
  render(<RequestBuilder organization={organization} />);
  fireEvent.change(screen.getByLabelText('Request title'), { target: { value: draft.title } });
  fireEvent.drop(screen.getByText('Drag files here or choose files'), { dataTransfer: { types: ['Files'], files: [file] } });
  fireEvent.change(await screen.findByLabelText('Catalogue match for Tonic'), { target: { value: 'tonic' } });
  fireEvent.change(screen.getByLabelText('Packaging', { exact: true }), { target: { value: '24 per carton' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add suggestions to draft' }));
  expect(screen.getByRole('img', { name: 'Indian Tonic Water' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(businessFetch).toHaveBeenCalledTimes(3));
  const [item] = JSON.parse(businessFetch.mock.calls[2][1].body).items;
  expect(item).toMatchObject({ product: 'tonic', name: 'Indian Tonic Water', packaging: '24 per carton', quantity: 4 });
  expect(item).not.toHaveProperty('reviewKey');
});

it('saves the line order after dragging and using move buttons', async () => {
  const initial = {
    _id: 'draft', title: 'Bar restock', status: 'draft',
    items: ['Soda', 'Tonic', 'Water'].map(name => ({ _id: name, name, quantity: 1, unit: 'bottle' })),
  };
  businessFetch.mockResolvedValue(initial);
  render(<RequestBuilder organization={organization} initial={initial} />);
  const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
  const handle = screen.getByRole('button', { name: 'Drag to reorder Soda' });
  const destination = screen.getByText('Water').closest('li')!;
  fireEvent.dragStart(handle, { dataTransfer });
  fireEvent.dragOver(destination, { dataTransfer });
  fireEvent.drop(destination, { dataTransfer });
  fireEvent.click(screen.getByRole('button', { name: 'Move Tonic down' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  await waitFor(() => expect(businessFetch).toHaveBeenCalledOnce());
  expect(JSON.parse(businessFetch.mock.calls[0][1].body).items.map((item: { name: string }) => item.name)).toEqual(['Water', 'Tonic', 'Soda']);
});

it('rescans a saved attachment and requires a choice before sending a quote request', async () => {
  const attachment = { _id: 'list', name: 'list.csv', contentType: 'text/csv', size: 20 };
  const draft = { _id: 'draft', title: 'Weekly restock', status: 'draft', items: [], attachments: [attachment] };
  const refresh = vi.fn();
  businessFetch.mockResolvedValueOnce({ attachment, items: [{ name: 'Tonic', quantity: 4, unit: 'case' }] })
    .mockResolvedValueOnce(draft).mockResolvedValueOnce({ status: 'submitted' });
  render(<RequestBuilder organization={organization} initial={draft} onRefresh={refresh} />);

  fireEvent.click(screen.getByRole('button', { name: 'Scan list.csv again' }));
  await screen.findByRole('link', { name: 'Review 1 scanned product' });
  expect(businessFetch.mock.calls[0][0]).toBe('/organizations/company/requests/draft/attachments/list/scan');
  expect(screen.getAllByRole('button', { name: 'Download list.csv' })).toHaveLength(1);

  const quote = screen.getByRole('button', { name: 'Request Best Price' });
  fireEvent.click(quote);
  expect((await screen.findByRole('alert')).textContent).toContain('Add the scanned products');
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Extracted suggestions' }));
  expect(businessFetch).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Keep attachments only' }));
  fireEvent.click(quote);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(JSON.parse(businessFetch.mock.calls[1][1].body).items).toEqual([]);
  expect(businessFetch.mock.calls[2][0]).toBe('/organizations/company/requests/draft/submit');
});
