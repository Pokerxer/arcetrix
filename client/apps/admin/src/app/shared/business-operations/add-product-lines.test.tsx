// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import AddProductLines, {
  lineProblem,
  newDraftLine,
} from './add-product-lines';

afterEach(cleanup);

test('adds several hand-entered lines in one request and reloads the request', async () => {
  const call = vi.fn(async () => ({ data: {} }));
  const onAdded = vi.fn();
  render(
    <AddProductLines
      requestPath="/admin/requests/r1"
      call={call as never}
      onAdded={onAdded}
    />
  );

  fireEvent.click(screen.getByRole('button', { name: 'Add product line' }));
  const submit = screen.getByRole('button', { name: 'Add 1 line to request' });
  expect((submit as HTMLButtonElement).disabled).toBe(true); // no product name yet

  fireEvent.change(screen.getByLabelText('Product name 1'), {
    target: { value: 'Monin Caramel Syrup' },
  });
  fireEvent.change(screen.getByLabelText('Quantity 1'), {
    target: { value: '3' },
  });
  fireEvent.change(screen.getByLabelText('Size 1'), {
    target: { value: '70cl' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add another line' }));
  fireEvent.change(screen.getByLabelText('Product name 2'), {
    target: { value: 'Monin Vanilla Syrup' },
  });
  fireEvent.change(screen.getByLabelText('Unit 2'), {
    target: { value: 'case' },
  });
  fireEvent.click(
    screen.getAllByRole('checkbox', { name: 'Allow alternatives' })[1]
  );

  fireEvent.click(
    screen.getByRole('button', { name: 'Add 2 lines to request' })
  );
  await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
  expect(call).toHaveBeenCalledWith('/admin/requests/r1/items', 'POST', {
    source: 'manual',
    items: [
      {
        name: 'Monin Caramel Syrup',
        quantity: 3,
        unit: 'unit',
        size: '70cl',
        allowAlternatives: true,
      },
      {
        name: 'Monin Vanilla Syrup',
        quantity: 1,
        unit: 'case',
        allowAlternatives: false,
      },
    ],
  });
  // The form closes and confirms; the button is ready for the next batch.
  expect((await screen.findByRole('status')).textContent).toContain(
    '2 product lines added.'
  );
  expect(
    (
      screen.getByRole('button', {
        name: 'Add product line',
      }) as HTMLButtonElement
    ).disabled
  ).toBe(false);
});

test('keeps the form open with the server error when the append is rejected', async () => {
  const call = vi.fn(async () => {
    throw new Error('The request changed. Refresh and try again.');
  });
  const onAdded = vi.fn();
  render(
    <AddProductLines
      requestPath="/admin/requests/r1"
      call={call as never}
      onAdded={onAdded}
    />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Add product line' }));
  fireEvent.change(screen.getByLabelText('Product name 1'), {
    target: { value: 'Tonic water' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Add 1 line to request' })
  );
  expect((await screen.findByRole('alert')).textContent).toContain(
    'The request changed. Refresh and try again.'
  );
  expect(onAdded).not.toHaveBeenCalled();
  expect(
    (screen.getByLabelText('Product name 1') as HTMLInputElement).value
  ).toBe('Tonic water');
});

test('rejects the same lines the server would, including numeric units', () => {
  const line = { ...newDraftLine(), name: 'Monin syrup' };
  expect(lineProblem(line)).toBeNull();
  expect(lineProblem({ ...line, name: ' ' })).toMatch(/product name/);
  expect(lineProblem({ ...line, quantity: '1.5' })).toMatch(/whole quantity/);
  expect(lineProblem({ ...line, quantity: '100001' })).toMatch(
    /whole quantity/
  );
  expect(lineProblem({ ...line, unit: '16000' })).toMatch(/not a number/);
});
