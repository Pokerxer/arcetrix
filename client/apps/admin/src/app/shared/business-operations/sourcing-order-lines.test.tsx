// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { useBusinessResource } from './business-api';
import type { SourcingWorkspaceData } from './sourcing-types';
import SourcingWorkspace from './sourcing-workspace';

const printed = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('./business-quote-document', async (original) => ({
  ...(await original<typeof import('./business-quote-document')>()),
  downloadSourcingQuotation: async (...args: unknown[]) => {
    printed.calls.push(args);
  },
}));

vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: { user: { role: 'admin', token: 'admin-signed' } },
    status: 'authenticated',
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const product = (itemId: string, name: string, extra: object = {}) => ({
  itemId,
  requested: { _id: itemId, name, quantity: 2, unit: 'bottle' },
  marketplaceOffers: [],
  requestedPackSize: 1,
  sourcing: null,
  ...extra,
});

function setup(items: object[]) {
  const writes: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options: RequestInit = {}) => {
      if (url.includes('/suppliers'))
        return Response.json({ success: true, data: { suppliers: [] } });
      if (url.includes('/products?'))
        return Response.json({ success: true, data: [] });
      if (url.includes('/catalogue?'))
        return Response.json({
          success: true,
          data: [
            { _id: 'p1', name: 'Monin Caramel Syrup', sku: 'MON-CAR' },
            { _id: 'p2', name: 'Monin Vanilla Syrup', sku: 'MON-VAN' },
          ],
        });
      if (url.endsWith('/sourcing') && (options.method ?? 'GET') === 'GET') {
        return Response.json({
          success: true,
          data: { editable: true, items },
        });
      }
      writes.push({
        url,
        method: options.method ?? 'GET',
        body: options.body ? JSON.parse(String(options.body)) : undefined,
      });
      return Response.json({ success: true, data: {} });
    })
  );
  const onLinesAdded = vi.fn();
  function Harness() {
    const resource = useBusinessResource<SourcingWorkspaceData>(
      '/admin/requests/r1/sourcing'
    );
    return (
      <SourcingWorkspace
        requestId="r1"
        status="under_review"
        resource={resource}
        onLinesAdded={onLinesAdded}
        request={
          {
            _id: 'r1',
            organization: { _id: 'o1', registeredName: 'Jabi Bar Lounge' },
          } as never
        }
      />
    );
  }
  render(<Harness />);
  return { writes, onLinesAdded };
}

test('renders sections and notes in order and numbers only product lines', async () => {
  setup([
    {
      itemId: 's1',
      lineType: 'section',
      requested: { _id: 's1', name: 'Syrups' },
    },
    product('a', 'Caramel Syrup'),
    {
      itemId: 'n1',
      lineType: 'note',
      requested: { _id: 'n1', name: 'Deliver chilled' },
    },
    product('b', 'Vanilla Syrup'),
  ]);
  expect(
    (
      (await screen.findByRole('textbox', {
        name: 'Section title',
      })) as HTMLInputElement
    ).value
  ).toBe('Syrups');
  expect(
    (screen.getByRole('textbox', { name: 'Note' }) as HTMLTextAreaElement).value
  ).toBe('Deliver chilled');
  expect(
    screen
      .getAllByRole('img', { name: /^Line \d+$/ })
      .map((node) => node.textContent)
  ).toEqual(['1', '2']);
  expect(screen.getByText('0 of 2 lines reviewed')).toBeTruthy();
});

test('footer adds a section and a note, then reloads the request', async () => {
  const { writes, onLinesAdded } = setup([product('a', 'Caramel Syrup')]);
  fireEvent.click(await screen.findByRole('button', { name: /Add a section/ }));
  const title = screen.getByRole('textbox', { name: 'New section title' });
  fireEvent.change(title, { target: { value: 'Syrups' } });
  fireEvent.keyDown(title, { key: 'Enter' });
  await waitFor(() => expect(onLinesAdded).toHaveBeenCalledTimes(1));
  expect(writes[0]).toEqual({
    url: expect.stringMatching(/\/admin\/requests\/r1\/items$/),
    method: 'POST',
    body: {
      source: 'manual',
      items: [{ lineType: 'section', name: 'Syrups' }],
    },
  });

  fireEvent.click(screen.getByRole('button', { name: /Add a note/ }));
  const note = screen.getByRole('textbox', { name: 'New note' });
  fireEvent.change(note, { target: { value: 'Deliver chilled' } });
  fireEvent.blur(note);
  await waitFor(() => expect(onLinesAdded).toHaveBeenCalledTimes(2));
  expect(writes[1].body).toEqual({
    source: 'manual',
    items: [{ lineType: 'note', name: 'Deliver chilled' }],
  });
});

test('Add a product searches the catalogue inline and adds the chosen product', async () => {
  const { writes, onLinesAdded } = setup([product('a', 'Caramel Syrup')]);
  fireEvent.click(await screen.findByRole('button', { name: /Add a product/ }));
  expect(
    (screen.getByRole('button', { name: /Add a product/ }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  fireEvent.change(screen.getByRole('combobox', { name: 'Search product' }), {
    target: { value: 'monin' },
  });
  fireEvent.mouseDown(
    await screen.findByRole('option', { name: /Monin Vanilla Syrup/ })
  );
  await waitFor(() => expect(onLinesAdded).toHaveBeenCalled());
  expect(writes[0].body).toEqual({
    source: 'manual',
    items: [
      {
        name: 'Monin Vanilla Syrup',
        product: 'p2',
        quantity: 1,
        unit: 'unit',
        allowAlternatives: true,
      },
    ],
  });
});

test('Catalogue adds several ticked products in one request', async () => {
  const { writes } = setup([]);
  fireEvent.click(await screen.findByRole('button', { name: /Catalogue/ }));
  fireEvent.change(
    screen.getByRole('searchbox', { name: 'Search the catalogue' }),
    { target: { value: 'monin' } }
  );
  const catalogue = screen.getByRole('region', { name: 'Catalogue' });
  fireEvent.click(
    await within(catalogue).findByRole('checkbox', {
      name: /Monin Caramel Syrup/,
    })
  );
  fireEvent.click(
    within(catalogue).getByRole('checkbox', { name: /Monin Vanilla Syrup/ })
  );
  fireEvent.click(
    within(catalogue).getByRole('button', { name: 'Add 2 products' })
  );
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(
    (writes[0].body as { items: { product: string }[] }).items.map(
      (item) => item.product
    )
  ).toEqual(['p1', 'p2']);
});

test('removing a line, editing a section and changing an unsourced quantity call the line endpoints', async () => {
  const { writes } = setup([
    {
      itemId: 's1',
      lineType: 'section',
      requested: { _id: 's1', name: 'Syrups' },
    },
    product('a', 'Caramel Syrup'),
  ]);
  const section = await screen.findByRole('textbox', { name: 'Section title' });
  fireEvent.change(section, { target: { value: 'Coffee syrups' } });
  fireEvent.blur(section);
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({
    url: expect.stringMatching(/\/items\/s1$/),
    method: 'PATCH',
    body: { name: 'Coffee syrups' },
  });

  const quantity = screen.getByRole('spinbutton', { name: 'Qty' });
  fireEvent.change(quantity, { target: { value: '5' } });
  fireEvent.keyDown(quantity, { key: 'Enter' });
  await waitFor(() => expect(writes).toHaveLength(2));
  expect(writes[1]).toMatchObject({
    url: expect.stringMatching(/\/items\/a$/),
    method: 'PATCH',
    body: { quantity: 5 },
  });

  fireEvent.click(screen.getByRole('button', { name: 'Remove Caramel Syrup' }));
  await waitFor(() => expect(writes).toHaveLength(3));
  expect(writes[2]).toMatchObject({
    url: expect.stringMatching(/\/items\/a$/),
    method: 'DELETE',
  });
});

test('tax % is saved with the line and included in the line total', async () => {
  const { writes } = setup([
    product('a', 'Caramel Syrup', {
      sourcing: {
        __v: 0,
        quotes: [],
        status: 'sourcing',
        proposedUnitPrice: 100,
      },
    }),
  ]);
  fireEvent.change(await screen.findByRole('spinbutton', { name: 'Tax %' }), {
    target: { value: '7.5' },
  });
  // 2 bottles × ₦100 = ₦200, plus 7.5% tax = ₦215.
  expect(screen.getAllByText(/215\.00/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await waitFor(() =>
    expect(writes.some((write) => write.method === 'PUT')).toBe(true)
  );
  expect(
    (
      writes.find((write) => write.method === 'PUT')!.body as {
        taxPercent: number;
      }
    ).taxPercent
  ).toBe(7.5);
});

test('a product missing from the catalogue can be quoted under a typed name', async () => {
  const { writes } = setup([product('a', 'Monin syrup')]);
  const search = await screen.findByRole('combobox', {
    name: 'Search catalogue for Monin syrup',
  });
  fireEvent.focus(search);
  fireEvent.change(search, { target: { value: 'Monin Caramel Syrup 70cl' } });
  fireEvent.mouseDown(
    await screen.findByRole('option', {
      name: /Quote as “Monin Caramel Syrup 70cl”/,
    })
  );
  expect(
    screen.getByText('Monin Caramel Syrup 70cl', { selector: 'span' })
  ).toBeTruthy();

  fireEvent.change(
    screen.getByRole('spinbutton', { name: 'Platform Cost (₦)' }),
    { target: { value: '15000' } }
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await waitFor(() =>
    expect(writes.some((write) => write.method === 'PUT')).toBe(true)
  );
  expect(writes.find((write) => write.method === 'PUT')!.body).toMatchObject({
    quotedName: 'Monin Caramel Syrup 70cl',
    manualUnitCost: 15000,
    status: 'available',
    quotes: [],
  });
});

test('Save draft saves every changed line, including a typed name with only a markup', async () => {
  const { writes } = setup([
    product('a', 'Monin syrup'),
    product('b', 'Vanilla Syrup'),
    product('c', 'Untouched'),
  ]);
  const saveDraft = await screen.findByRole('button', { name: 'Save draft' });
  expect((saveDraft as HTMLButtonElement).disabled).toBe(true);

  const search = screen.getByRole('combobox', {
    name: 'Search catalogue for Monin syrup',
  });
  fireEvent.focus(search);
  fireEvent.change(search, { target: { value: 'Monin Caramel Syrup 70cl' } });
  fireEvent.mouseDown(
    await screen.findByRole('option', {
      name: /Quote as “Monin Caramel Syrup 70cl”/,
    })
  );
  const [markupA, markupB] = screen.getAllByRole('spinbutton', {
    name: 'Markup %',
  });
  fireEvent.change(markupA, { target: { value: '20' } });
  fireEvent.change(screen.getAllByRole('spinbutton', { name: 'Tax %' })[1], {
    target: { value: '7.5' },
  });
  void markupB;

  fireEvent.click(screen.getByRole('button', { name: 'Save draft (2)' }));
  await waitFor(() =>
    expect(writes.filter((write) => write.method === 'PUT')).toHaveLength(2)
  );
  const puts = writes.filter((write) => write.method === 'PUT');
  expect(puts.map((write) => write.url.split('/').pop())).toEqual(['a', 'b']);
  expect(puts[0].body).toMatchObject({
    quotedName: 'Monin Caramel Syrup 70cl',
    sellingMarkupPercent: 20,
    status: 'sourcing',
  });
  expect(puts[1].body).toMatchObject({ taxPercent: 7.5, status: 'sourcing' });
  expect(
    (await screen.findAllByRole('status')).some(
      (node) => node.textContent === '2 lines saved as draft.'
    )
  ).toBe(true);
});

test('a saved manually costed line re-saves without demanding an external supplier', async () => {
  const { writes } = setup([
    product('a', 'Chocolate Sauce', {
      requested: {
        _id: 'a',
        name: 'Chocolate Sauce',
        quantity: 1,
        unit: 'bottle',
        allowAlternatives: true,
      },
      sourcing: {
        __v: 1,
        status: 'available',
        proposedUnitPrice: 13000,
        manualUnitCost: 10000,
        sellingMarkupPercent: 30,
        quotedName: 'Sport Passion Fruit Syrup',
        quotes: [
          {
            manualCost: true,
            allocatedQuantity: 1,
            availableQuantity: 1,
            unitCost: 10000,
            verifiedAt: '2026-11-30T20:06:00.000Z',
          },
        ],
      },
    }),
  ]);
  await screen.findByText('Sport Passion Fruit Syrup', { selector: 'span' });
  // The manual cost is not an external supplier offer, so no supplier picker or vendor warning.
  expect(screen.queryByRole('combobox', { name: /Source/ })).toBeNull();
  expect(screen.queryByText(/Choose an external supplier/)).toBeNull();
  expect(
    screen.queryByText('No marketplace vendors found for this product.')
  ).toBeNull();

  fireEvent.change(screen.getByRole('spinbutton', { name: 'Markup %' }), {
    target: { value: '35' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save sourcing line' }));
  await waitFor(() =>
    expect(writes.some((write) => write.method === 'PUT')).toBe(true)
  );
  expect(writes.find((write) => write.method === 'PUT')!.body).toMatchObject({
    status: 'available',
    quotes: [],
    manualUnitCost: 10000,
    sellingMarkupPercent: 35,
    quotedName: 'Sport Passion Fruit Syrup',
  });
});

test('Download quote saves unsaved lines first, then downloads the latest saved lines', async () => {
  printed.calls.length = 0;
  const { writes } = setup([
    product('a', 'Caramel Syrup', {
      sourcing: {
        __v: 0,
        quotes: [],
        status: 'sourcing',
        proposedUnitPrice: 100,
      },
    }),
  ]);
  fireEvent.change(await screen.findByRole('spinbutton', { name: 'Tax %' }), {
    target: { value: '5' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Download quote' }));
  await waitFor(() => expect(printed.calls).toHaveLength(1));
  expect(writes.find((write) => write.method === 'PUT')!.body).toMatchObject({
    taxPercent: 5,
  });
  const [request, lines] = printed.calls[0] as [
    { _id: string },
    { itemId: string }[],
  ];
  expect(request._id).toBe('r1');
  expect(lines.map((line) => line.itemId)).toEqual(['a']);
});
