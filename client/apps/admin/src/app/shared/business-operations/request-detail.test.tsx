// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import RequestDetail from './request-detail';
import RequestPage from '@/app/(hydrogen)/business-operations/requests/[id]/page';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'admin', token: 'admin-signed' } }, status: 'authenticated' }),
}));
vi.mock('./sourcing-workspace', () => ({ default: () => <h2>Sourcing workspace</h2> }));
vi.mock('@/utils/print/pdf-render', () => ({
  renderDocument: vi.fn(() => {
    const doc: { autoPrint: () => unknown; output: (type: string) => unknown; save: () => void } = {
      autoPrint: () => doc, output: () => undefined, save: () => {},
    };
    doc.output = vi.fn(() => new Blob(['pdf']));
    doc.autoPrint = vi.fn(() => doc);
    doc.save = vi.fn();
    return doc;
  }),
}));

const quote = {
  _id: 'quote-2', version: 2, status: 'sent', validUntil: '2099-01-01T00:00:00.000Z',
  lines: [], receipts: [], total: 12000, balance: 12000, amountPaid: 0,
};

function stubApi(overrides: {
  row?: Record<string, unknown>;
  quotes?: unknown[];
  put?: (body: Record<string, unknown>) => void;
} = {}) {
  let updated = false;
  const { row: rowOverrides = {}, quotes: quoteList = [quote], put } = overrides;
  return vi.fn(async (url: string, options: RequestInit) => {
    if (options.method === 'PATCH') {
      updated = true;
      return Response.json({ success: true, data: { ...baseRow, ...rowOverrides } });
    }
    if (url.includes('/suppliers')) return Response.json({ success: true, data: { suppliers: [] } });
    if (url.endsWith('/sourcing')) return Response.json({
      success: true, data: { editable: true, items: [], ...(rowOverrides.sourcing as object | undefined) },
    });
    if (url.endsWith('/quotes')) return Response.json({ success: true, data: quoteList });
    return Response.json({ success: true, data: updated
      ? { ...baseRow, ...rowOverrides, status: 'under_review', allowedStatuses: ['sourcing_in_progress'] }
      : { ...baseRow, ...rowOverrides } });
  });
}

const baseRow = {
  _id: 'request-1', title: 'Bar restock', status: 'submitted', allowedStatuses: ['under_review'],
  organization: { _id: 'business-1', registeredName: 'Example Hotel' },
  items: [{ _id: 'line-1', name: 'Tonic', quantity: 2, unit: 'cases' }],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

test('the detail return link restores validated queue filters', async () => {
  vi.stubGlobal('fetch', stubApi());
  render(await RequestPage({
    params: Promise.resolve({ id: 'request-1' }),
    searchParams: Promise.resolve({ q: 'gin & tonic', stage: 'review', recurring: 'true', page: '2', next: 'https://example.invalid/' }),
  }));
  expect(screen.getByRole('link', { name: 'Procurement requests' }).getAttribute('href'))
    .toBe('/business-operations/requests?q=gin+%26+tonic&stage=review&recurring=true&page=2');
});

test('renders the workflow stepper and mounts only the active tab', async () => {
  const fetch = stubApi();
  vi.stubGlobal('fetch', fetch);
  render(<RequestDetail id="request-1" />);

  // 'submitted' opens the products tab; sourcing stays unmounted.
  expect((await screen.findByRole('heading', { name: 'Bar restock' })).textContent).toContain('Bar restock');
  expect(within(screen.getByRole('region', { name: 'Requested products' })).getByRole('table').textContent).toContain('2 cases');
  expect(screen.queryByText('Sourcing workspace')).toBeNull();

  const stepper = within(screen.getByRole('navigation', { name: 'Request progress' }));
  expect(stepper.getByRole('button', { name: 'Review' }).getAttribute('aria-current')).toBe('step');
  fireEvent.click(stepper.getByRole('button', { name: 'Sourcing · 0/1' }));
  expect(await screen.findByRole('heading', { name: 'Sourcing workspace' })).toBeTruthy();
  expect(window.location.hash).toBe('#sourcing');
  expect(screen.queryByRole('region', { name: 'Requested products' })).toBeNull();

  fireEvent.click(screen.getByRole('tab', { name: 'Quotations' }));
  expect(await screen.findByText('Version 2')).toBeTruthy();
  expect(window.location.hash).toBe('#quotations');
  expect(screen.queryByRole('heading', { name: 'Sourcing workspace' })).toBeNull();
});

test('deep quote links open the quotations tab with the quote card revealed', async () => {
  const fetch = stubApi();
  vi.stubGlobal('fetch', fetch);
  window.history.replaceState(null, '', '/business-operations/requests/request-1#quote-2');
  render(<RequestDetail id="request-1" />);

  await screen.findByText('Version 2');
  expect(document.querySelector<HTMLDetailsElement>('details#quote-2')?.open).toBe(true);
  expect(screen.getByRole('tab', { name: 'Quotations' }).getAttribute('aria-selected')).toBe('true');
});

test('print and send live in the header actions', async () => {
  const fetch = stubApi();
  vi.stubGlobal('fetch', fetch);
  URL.createObjectURL = vi.fn(() => 'blob:print-url') as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn() as typeof URL.revokeObjectURL;
  const open = vi.spyOn(window, 'open').mockReturnValue(window);
  render(<RequestDetail id="request-1" />);

  await screen.findByRole('button', { name: 'Send quotation' });
  fireEvent.click(screen.getByRole('button', { name: 'Print request' }));
  await waitFor(() => expect(open).toHaveBeenCalledWith('blob:print-url', '_blank'));
  vi.restoreAllMocks();
});

test('update status opens its own panel, supports cancellation and saves', async () => {
  const fetch = stubApi({ row: { allowedStatuses: ['under_review', 'cancelled'] } });
  vi.stubGlobal('fetch', fetch);
  render(<RequestDetail id="request-1" />);

  fireEvent.click(await screen.findByRole('button', { name: 'Update status' }));
  expect(screen.getByLabelText('Next status')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Next status'), { target: { value: 'cancelled' } });
  const panelSubmit = screen.getAllByRole('button', { name: 'Update status' })
    .find(button => button.getAttribute('type') === 'submit') as HTMLButtonElement;
  expect(panelSubmit.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Confirm cancellation of this request' }));
  expect(panelSubmit.disabled).toBe(false);
  fireEvent.click(panelSubmit);
  await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/admin\/requests\/request-1$/),
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'cancelled', note: '' }) })));
});

test('transcription is promoted on the products tab for list-only requests', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json({
    success: true,
    data: url.includes('/suppliers') ? { suppliers: [] } : url.endsWith('/sourcing') ? { editable: true, items: [] } : url.endsWith('/quotes') ? [] : {
      _id: 'request-1', title: 'Uploaded stock list', status: 'submitted', allowedStatuses: ['under_review'],
      items: [], attachments: [{ _id: 'file-1', name: 'Stock.pdf', size: 512, contentType: 'application/pdf' }],
    },
  })));
  render(<RequestDetail id="request-1" />);
  await screen.findByRole('heading', { name: 'Uploaded stock list' });
  expect(screen.getByRole('button', { name: 'Stock.pdf download' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Transcribe the uploaded list' })).toBeTruthy();
});

test('keeps the last request visible and locks editing if a refresh fails', async () => {
  let reads = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/suppliers')) return Response.json({ success: true, data: { suppliers: [] } });
    if (url.endsWith('/sourcing')) return Response.json({ success: true, data: { editable: true, items: [] } });
    if (url.endsWith('/quotes')) return Response.json({ success: true, data: [] });
    if (++reads === 2) return Response.json({ success: false, message: 'Refresh unavailable.' }, { status: 503 });
    return Response.json({ success: true, data: {
      _id: 'request-1', title: 'Bar stock', status: 'submitted', allowedStatuses: ['under_review'], items: [],
    } });
  }));
  render(<RequestDetail id="request-1" />);
  const refresh = await screen.findByRole('button', { name: 'Refresh' });
  await waitFor(() => expect((refresh as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(refresh);
  expect((await screen.findByRole('alert')).textContent).toContain('Showing the last loaded request');
  expect(screen.getByRole('heading', { name: 'Bar stock' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Update status' }));
  expect((screen.getByLabelText('Next status') as HTMLSelectElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect((screen.getByLabelText('Next status') as HTMLSelectElement).disabled).toBe(false));
});
