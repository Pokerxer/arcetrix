// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const fxRevaluation = vi.fn();
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { token: 't' } } }) }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/accounting.service', () => ({ accountingService: { fxRevaluation: (...a: unknown[]) => fxRevaluation(...a) } }));

import FxRevaluationModal from './fx-revaluation-modal';

afterEach(() => { cleanup(); fxRevaluation.mockReset(); });

it('sends the statement balance and shows the posted gain', async () => {
  fxRevaluation.mockResolvedValue({ data: { currency: 'USD', baseCurrency: 'NGN', bankAccount: '1110', foreignBalance: 1610,
    rate: 1650, asOf: '2026-12-08', bookedBefore: 2576000, revaluedTo: 2656500, difference: 80500, entryId: 'je1' } });
  const onPosted = vi.fn();
  render(<FxRevaluationModal banks={[{ code: '1110', currency: 'USD', name: 'Bank (USD)' }]} onClose={() => {}} onPosted={onPosted} />);
  const revalue = screen.getByRole('button', { name: 'Revalue' });
  expect((revalue as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByPlaceholderText('e.g. 1,610.00'), { target: { value: '1,610' } });
  fireEvent.change(screen.getByLabelText('Statement date'), { target: { value: '2026-12-08' } });
  fireEvent.click(revalue);
  await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/FX gain \(4200\) of NGN 80,500/));
  expect(fxRevaluation).toHaveBeenCalledWith('t', { currency: 'USD', foreignBalance: 1610, date: '2026-12-08' });
  expect(onPosted).toHaveBeenCalled();
});

it('keeps Revalue disabled for a negative balance', () => {
  render(<FxRevaluationModal banks={[{ code: '1110', currency: 'USD', name: 'Bank (USD)' }]} onClose={() => {}} onPosted={() => {}} />);
  fireEvent.change(screen.getByPlaceholderText('e.g. 1,610.00'), { target: { value: '-5' } });
  expect((screen.getByRole('button', { name: 'Revalue' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(/zero or more/)).toBeTruthy();
});
