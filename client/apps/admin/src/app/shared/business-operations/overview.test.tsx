// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import Overview from './overview';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'admin', token: 'admin-signed' } }, status: 'authenticated' }),
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test('shows live queue counts and opens a submitted request directly', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/admin/overview')) return Response.json({
      success: true, data: { requestCounts: { submitted: 6 }, orders: { active: 2, completed: 3, totalPurchases: 20000 } },
    });
    if (url.includes('/admin/organizations')) return Response.json({ success: true, data: [], pagination: { total: 4 } });
    return Response.json({ success: true, data: [
      { _id: 'request-1', title: 'Lobby restock', organization: { registeredName: 'Example Hotel' }, createdAt: '2026-11-26' },
    ] });
  }));
  render(<Overview />);
  const queues = within(screen.getByRole('region', { name: 'Work queues' }));
  const apps = await queues.findByRole('link', { name: /Applications awaiting verification.*4 records/ });
  expect(apps.getAttribute('href')).toBe('/business-operations/accounts?status=pending_verification');
  expect(queues.getByRole('link', { name: /Requests awaiting review.*6 records/ }).getAttribute('href')).toBe('/business-operations/requests?status=submitted');
  const submission = await screen.findByRole('link', { name: /Lobby restock.*Example Hotel/ });
  expect(submission.getAttribute('href')).toBe('/business-operations/requests/request-1');
});
