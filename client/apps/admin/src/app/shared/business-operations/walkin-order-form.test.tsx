// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import WalkinOrderForm from './walkin-order-form';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'admin', token: 'admin-signed' } }, status: 'authenticated' }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

function fillRequired() {
  fireEvent.change(screen.getByLabelText('Business name *'), { target: { value: 'Corner Lounge' } });
  fireEvent.change(screen.getByLabelText('Request title *'), { target: { value: 'Weekend stock' } });
  fireEvent.change(screen.getByLabelText('Delivery address *'), { target: { value: 'Wuse 2, Abuja' } });
}

test('creates a walk-in order without product lines when the starter row is blank', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, data: { _id: 'new-request' } }, { status: 201 }));
  vi.stubGlobal('fetch', fetch);
  render(<WalkinOrderForm />);
  fillRequired();
  fireEvent.click(screen.getByRole('button', { name: 'Create walk-in order' }));
  await waitFor(() => expect(push).toHaveBeenCalledWith('/business-operations/requests/new-request'));
  const body = JSON.parse(fetch.mock.calls[0][1].body) as { request: { items?: unknown }; business: { registeredName: string } };
  expect(body.request.items).toBeUndefined();
  expect(body.business.registeredName).toBe('Corner Lounge');
});

test('blocks a partly filled product line before calling the API', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(<WalkinOrderForm />);
  fillRequired();
  fireEvent.change(screen.getByLabelText('Product name, line 1'), { target: { value: 'Gin' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create walk-in order' }));
  expect(screen.getByRole('alert').textContent).toMatch(/whole quantity/);
  expect(fetch).not.toHaveBeenCalled();
});

test('labels the business address separately from the delivery address and can close', () => {
  const close = vi.fn();
  render(<WalkinOrderForm onClose={close} />);
  expect(screen.getAllByLabelText(/address/i).map(field => field.closest('label')?.textContent)).toEqual(['Business address', 'Delivery address *']);
  fireEvent.click(screen.getByRole('button', { name: 'Close walk-in order form' }));
  expect(close).toHaveBeenCalled();
});
