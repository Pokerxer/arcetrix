// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AccountsQueue, RequestsQueue } from './queues';

const session = vi.hoisted(() => ({ role: 'admin', token: 'admin-signed' }));
const push = vi.hoisted(() => vi.fn());
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { ...session } }, status: 'authenticated' }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
  session.role = 'admin';
  session.token = 'admin-signed';
});

const envelope = (registeredName: string) => ({
  success: true,
  data: [{
    _id: 'org-id',
    registeredName,
    contactName: 'Test contact',
    email: 'test@example.invalid',
    status: 'pending_verification',
    tier: 'business',
    category: 'restaurant',
    createdAt: '2026-11-25',
  }],
  pagination: { page: 1, limit: 25, total: 1 },
});

test('tenant staff never fetch private Business queues', () => {
  session.role = 'tenant_staff';
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(<RequestsQueue />);
  expect(screen.getByRole('alert').textContent).toContain('administrator');
  expect(fetch).not.toHaveBeenCalled();
});

test('an earlier search cannot overwrite the chosen filter', async () => {
  let settle: (value: Response) => void = () => {};
  const fetch = vi.fn()
    .mockImplementationOnce(() => new Promise<Response>((resolve) => { settle = resolve; }))
    .mockResolvedValueOnce(Response.json(envelope('Current Account')));
  vi.stubGlobal('fetch', fetch);
  render(<AccountsQueue />);
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'pending_verification' } });
  const link = await screen.findByRole('link', { name: /Current Account/ });
  expect(link.getAttribute('href')).toBe('/business-operations/accounts/org-id');
  expect(String(fetch.mock.calls[1][0])).toContain('status=pending_verification');
  await act(async () => settle(Response.json(envelope('Previous Account'))));
  expect(screen.queryByText('Previous Account')).toBeNull();
});

test('a changed admin session immediately clears the previous queue', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json(envelope('Previous Session Account')))
    .mockImplementationOnce(() => new Promise<Response>(() => {}));
  vi.stubGlobal('fetch', fetch);
  const screenView = render(<AccountsQueue />);
  await screen.findByText('Previous Session Account');
  session.token = 'new-admin-token';
  screenView.rerender(<AccountsQueue />);
  expect(screen.queryByText('Previous Session Account')).toBeNull();
});

test('opens a review shortcut with the submitted status already selected', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<RequestsQueue initialStatus="submitted" />);
  await screen.findByText('No procurement requests match these filters.');
  expect(screen.getByText('Status · Submitted')).toBeTruthy();
  const filters = screen.getByRole('button', { name: /Filters/ });
  expect(filters.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(filters);
  expect((screen.getByLabelText('Exact status') as HTMLSelectElement).value).toBe('submitted');
  expect(String(fetch.mock.calls[0][0])).toContain('status=submitted');
});

test('restores account filters from the URL and restarts pagination when staff sort', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json(envelope('Restored Account')));
  vi.stubGlobal('fetch', fetch);
  window.history.replaceState(null, '', '/business-operations/accounts?status=approved&q=hotel&page=2');
  try {
    render(<AccountsQueue initial={{ status: 'approved', q: 'hotel', page: '2' }} />);
    await screen.findByRole('link', { name: /Restored Account/ });
    const first = new URL(String(fetch.mock.calls[0][0]));
    expect(first.searchParams.get('status')).toBe('approved');
    expect(first.searchParams.get('q')).toBe('hotel');
    expect(first.searchParams.get('page')).toBe('2');

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'oldest' } });
    await screen.findByRole('link', { name: /Restored Account/ });
    const sorted = new URL(String(fetch.mock.calls[1][0]));
    expect(sorted.searchParams.get('sort')).toBe('oldest');
    expect(sorted.searchParams.get('page')).toBe('1');
    expect(window.location.search).toBe('?q=hotel&status=approved&sort=oldest');
  } finally {
    window.history.replaceState(null, '', '/');
  }
});

test('switches the account directory between list and grid without reloading records', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(envelope('Grid Account')));
  vi.stubGlobal('fetch', fetch);
  render(<AccountsQueue />);
  const before = await screen.findByRole('link', { name: /Grid Account/ });
  expect(before.getAttribute('href')).toBe('/business-operations/accounts/org-id');

  fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
  expect(screen.getByRole('heading', { name: 'Grid Account' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Grid view' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'List view' }));
  expect(screen.queryByRole('heading', { name: 'Grid Account' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('restores the request stage and recurring filter and opens the selected stage on page one', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({
    success: true,
    data: [{ _id: 'request-1', title: 'Restaurant stock', status: 'sourcing_in_progress', items: [] }],
    pagination: { page: 1, limit: 25, total: 60 },
  }));
  vi.stubGlobal('fetch', fetch);
  window.history.replaceState(null, '', '/business-operations/requests');
  try {
    render(<RequestsQueue initial={{ stage: 'sourcing', recurring: 'true', page: '2' }} />);
    await screen.findByRole('link', { name: 'Restaurant stock' });
    expect(screen.getByRole('button', { name: 'Sourcing' }).getAttribute('aria-pressed')).toBe('true');
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get('page')).toBe('2');
    fireEvent.click(screen.getByRole('button', { name: 'Payment due' }));
    await screen.findByRole('link', { name: 'Restaurant stock' });
    const selected = new URL(String(fetch.mock.calls[1][0])).searchParams;
    expect(selected.get('stage')).toBe('payments');
    expect(selected.get('page')).toBe('1');
    expect(selected.get('recurring')).toBe('true');
    expect(window.location.search).toBe('?stage=payments&recurring=true');
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
    fireEvent.change(screen.getByLabelText('Exact status'), { target: { value: 'submitted' } });
    await screen.findByRole('link', { name: 'Restaurant stock' });
    const specific = new URL(String(fetch.mock.calls[2][0])).searchParams;
    expect(specific.get('stage')).toBeNull();
    expect(specific.get('status')).toBe('submitted');
  } finally {
    window.history.replaceState(null, '', '/');
  }
});

test('shows stage counts, product-only line totals and overdue deliveries in the request queue', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({
    success: true,
    data: [{
      _id: 'request-2', title: 'Hotel bar restock', status: 'sourcing_in_progress', deliveryDate: '2020-01-02',
      createdAt: '2026-11-01', updatedAt: '2026-11-20', organization: { _id: 'org', registeredName: 'Transcorp Hotel' },
      items: [{ _id: 'a', name: 'Gin' }, { _id: 'b', lineType: 'section', name: 'Bar' }, { _id: 'c', name: 'Tonic' }],
    }],
    pagination: { page: 1, limit: 25, total: 1 },
    stageCounts: { all: 12, review: 3, sourcing: 1, quotations: 0, payments: 2, procurement: 4, deliveries: 0, closed: 2 },
  }));
  vi.stubGlobal('fetch', fetch);
  render(<RequestsQueue />);
  await screen.findByRole('link', { name: 'Hotel bar restock' });
  expect(screen.getByRole('button', { name: /Procurement/ }).textContent).toContain('4');
  expect(screen.getByRole('button', { name: /All requests/ }).textContent).toContain('12');
  expect(screen.getByRole('button', { name: /Closed/ })).toBeTruthy();
  const row = screen.getByRole('link', { name: 'Hotel bar restock' }).closest('li')!;
  expect(row.textContent).toContain('2 product lines');
  expect(row.textContent).toContain('Overdue');
  expect(row.textContent).toContain('Transcorp Hotel');
  expect(row.textContent).toContain('Updated');
});

test('stage counts clear on a session change and a denied session', async () => {
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ success: true, data: [], stageCounts: { all: 42, review: 3 } }))
    .mockImplementationOnce(() => new Promise<Response>(() => {})));
  const screenView = render(<RequestsQueue />);
  await screen.findByRole('button', { name: /All requests.*42/ });
  session.token = 'new-admin-token';
  screenView.rerender(<RequestsQueue />);
  expect(screen.queryByRole('button', { name: /All requests.*42/ })).toBeNull();
  session.role = 'tenant_staff';
  screenView.rerender(<RequestsQueue />);
  expect(screen.getByRole('alert').textContent).toContain('administrator');
  expect(screen.queryByRole('button', { name: /All requests.*42/ })).toBeNull();
});

test('request links carry the active queue filters in list and grid views', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({
    success: true, data: [{ _id: 'request-1', title: 'Hotel bar restock', status: 'submitted', items: [] }],
    pagination: { page: 2, limit: 25, total: 50 },
  }));
  vi.stubGlobal('fetch', fetch);
  render(<RequestsQueue initial={{ q: 'gin & tonic', status: 'submitted', recurring: 'true', page: '2' }} />);
  const expected = '/business-operations/requests/request-1?q=gin+%26+tonic&status=submitted&recurring=true&page=2';
  expect((await screen.findByRole('link', { name: 'Hotel bar restock' })).getAttribute('href')).toBe(expected);
  fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
  expect(screen.getByRole('link', { name: /Hotel bar restock/ }).getAttribute('href')).toBe(expected);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('a stale page gives a recovery action and keeps the current filter', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({
    success: true, data: [], pagination: { page: 3, limit: 25, total: 40 },
  }));
  vi.stubGlobal('fetch', fetch);
  render(<RequestsQueue initial={{ stage: 'review', page: '3' }} />);
  await screen.findByText('This page is no longer available.');
  expect(screen.queryByText('No procurement requests match these filters.')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back to results' }));
  expect(document.activeElement).toBe(screen.getByRole('status'));
  const restored = new URL(String(fetch.mock.calls[1][0])).searchParams;
  expect(restored.get('page')).toBe('2');
  expect(restored.get('stage')).toBe('review');
});

test('the compact stage selector and clear action retain usable keyboard focus', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({ success: true, data: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<RequestsQueue initial={{ q: 'tonic', page: '2' }} />);
  const stage = screen.getByLabelText('Request stage');
  stage.focus();
  fireEvent.change(stage, { target: { value: 'review' } });
  expect(new URL(String(fetch.mock.calls[1][0])).searchParams.toString()).toBe('q=tonic&stage=review&page=1&limit=25');
  expect(document.activeElement).toBe(stage);
  await screen.findByText('No procurement requests match these filters.');
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  const search = screen.getByRole('searchbox', { name: 'Search requests' }) as HTMLInputElement;
  expect(search.value).toBe('');
  expect(document.activeElement).toBe(search);
  await screen.findByText('No procurement requests yet.');
});

test('walk-in intake focuses the form and restores focus on close', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: true, data: [] })));
  render(<RequestsQueue />);
  await screen.findByText('No procurement requests yet.');
  const open = screen.getByRole('button', { name: 'New walk-in order' });
  fireEvent.click(open);
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Business name *' }));
  fireEvent.click(screen.getByRole('button', { name: 'Close walk-in order form' }));
  expect(document.activeElement).toBe(open);
  expect(open.getAttribute('aria-expanded')).toBe('false');
});

test('an unfiltered empty request queue says so instead of blaming filters', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: true, data: [], pagination: { page: 1, limit: 25, total: 0 } })));
  render(<RequestsQueue />);
  await screen.findByText('No procurement requests yet.');
  expect(screen.queryByRole('button', { name: 'Show all requests' })).toBeNull();
});
