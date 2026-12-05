// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { whatsappOrderService } from '@/services/whatsapp-order.service';
import OrderBuilder from './order-builder';
import EditQuotationView from './edit-quotation-view';

vi.mock('@/hooks/use-authorization', () => ({
  useAuthorization: () => ({ user: { token: 'staff-token' } }),
}));
vi.mock('./builder-scan-drawer', () => ({ default: () => null }));

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('saves a named quotation without registering a customer or creating an order', async () => {
  sessionStorage.setItem('dh:wa-builder-draft-v2', JSON.stringify({
    customer: { firstName: '', lastName: '', email: '', phone: '' },
    delivery: { address: '', state: '', lga: '', zipCode: '', country: 'Nigeria' },
    lines: [{
      key: 'line', lineType: 'product', productName: 'Woodford Reserve',
      subProductId: 'listing', sizeId: 'size', quantity: 1, unitPrice: 29000, availableStock: 3,
    }],
  }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const { pathname } = new URL(url);
    const data = pathname.endsWith('/validate')
      ? { items: [{ subProductId: 'listing', sizeId: 'size', status: 'ok', currentPrice: 29000, maxQuantity: 3 }] }
      : { customers: [] };
    return new Response(JSON.stringify({ success: true, data }));
  }));
  const save = vi.spyOn(whatsappOrderService, 'saveQuotation').mockImplementation(async (_token, id, draft) => ({
    quote: { ...draft, _id: id, createdAt: new Date().toISOString(), subtotal: 29000, total: 29000 },
  }));
  const saveCustomer = vi.spyOn(whatsappOrderService, 'saveCustomer');
  const createOrder = vi.spyOn(whatsappOrderService, 'createOrder');
  render(<OrderBuilder />);

  fireEvent.change(screen.getByLabelText(/customer name for quotation/i), { target: { value: 'Ada Okafor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Quotation' }));
  const saveAction = await screen.findByRole<HTMLButtonElement>('menuitem', { name: 'Save quotation' });
  await waitFor(() => expect(saveAction.disabled).toBe(false));
  fireEvent.click(saveAction);
  await waitFor(() => expect(save).toHaveBeenCalledWith('staff-token', expect.any(String), expect.objectContaining({
    customerId: undefined,
    customer: expect.objectContaining({ fullName: 'Ada Okafor', email: '', phone: '' }),
  })));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Create order' }).disabled).toBe(true);
  expect(saveCustomer).not.toHaveBeenCalled();
  expect(createOrder).not.toHaveBeenCalled();
});

it('prints and saves a quotation for an out-of-stock line while Create order stays blocked', async () => {
  sessionStorage.setItem('dh:wa-builder-draft-v2', JSON.stringify({
    customer: { firstName: '', lastName: '', email: '', phone: '' },
    delivery: { address: '', state: '', lga: '', zipCode: '', country: 'Nigeria' },
    lines: [{
      key: 'line', lineType: 'product', productName: 'Woodford Reserve',
      subProductId: 'listing', sizeId: 'size', quantity: 4, unitPrice: 29000, availableStock: 0,
    }],
  }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const { pathname } = new URL(url);
    const data = pathname.endsWith('/validate')
      ? { items: [{ subProductId: 'listing', sizeId: 'size', status: 'out_of_stock', maxQuantity: 0 }] }
      : { customers: [] };
    return new Response(JSON.stringify({ success: true, data }));
  }));
  const printModule = await import('@/utils/print/whatsapp-order-print');
  const print = vi.spyOn(printModule, 'printWhatsappQuotation').mockImplementation(() => undefined as never);
  const save = vi.spyOn(whatsappOrderService, 'saveQuotation').mockImplementation(async (_token, id, draft) => ({
    quote: { ...draft, _id: id, createdAt: new Date().toISOString(), subtotal: 116000, total: 116000 },
  }));
  render(<OrderBuilder />);

  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/customer name for quotation/i), { target: { value: 'Ada Okafor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Quotation' }));
  const printAction = await screen.findByRole<HTMLButtonElement>('menuitem', { name: 'Print quotation' });
  await waitFor(() => expect(printAction.disabled).toBe(false));
  fireEvent.click(printAction);
  expect(print).toHaveBeenCalledWith(expect.objectContaining({
    lines: [expect.objectContaining({ productName: 'Woodford Reserve', quantity: 4, unitPrice: 29000 })],
  }));
  fireEvent.click(screen.getByRole('button', { name: 'Quotation' }));
  const saveAction = await screen.findByRole<HTMLButtonElement>('menuitem', { name: 'Save quotation' });
  await waitFor(() => expect(saveAction.disabled).toBe(false));
  fireEvent.click(saveAction);
  await waitFor(() => expect(save).toHaveBeenCalled());
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Create order' }).disabled).toBe(true);
});

it('labels the intake as a business order in business mode', () => {
  render(<OrderBuilder business />);
  expect(screen.getByRole('heading', { name: 'New business order' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'New WhatsApp order' })).toBeNull();
});

it('fills a product row from tenant stock and submits a pinned delivery with a zero fee', async () => {
  const customer = {
    _id: 'customer',
    firstName: 'Ada',
    lastName: 'Okafor',
    email: 'ada@example.com',
    phone: '+2348012345678',
  };
  const product = { _id: 'product', name: 'Woodford Reserve' };
  const variant = {
    sizeId: 'size',
    displayName: '70cl',
    availableStock: 103,
    marketplacePrice: 28500,
  };
  let available = false;
  sessionStorage.setItem(
    'dh:wa-builder-draft-v2',
    JSON.stringify({
      customer,
      lines: [],
      delivery: {
        address: 'Customer street',
        state: 'Lagos',
        lga: 'Ikeja',
        zipCode: '',
        country: 'Nigeria',
        pin: { lat: 6.6, lon: 3.4 },
      },
    })
  );

  const request = vi.fn(async (url: string, options?: RequestInit) => {
    const { pathname } = new URL(url);
    const json = (data: unknown) =>
      new Response(JSON.stringify({ success: true, data }));
    if (pathname === '/api/whatsapp-orders/customers/customer')
      return json({ customer, addresses: [] });
    if (pathname === '/api/subproducts')
      return json({
        subProducts: [{ _id: 'listing', product }],
        pagination: { total: 1 },
      });
    if (pathname === '/api/whatsapp-orders/catalogue/offers')
      return json({
        offers: [
          {
            productId: product._id,
            subProductId: 'listing',
            tenantId: 'tenant',
            tenantName: 'Wyn City',
            sizes: [variant],
          },
        ],
      });
    if (pathname === '/api/shipping/lgas') return json(['Ikeja']);
    if (pathname === '/api/shipping/calculate')
      return json({ baseFee: 4300, source: 'google', distanceKm: 14 });
    if (pathname === '/api/whatsapp-orders/catalogue/validate') {
      const {
        items: [line],
      } = JSON.parse(String(options?.body)) as {
        items: Array<{ quantity: number }>;
      };
      const status = !available
        ? 'out_of_stock'
        : line.quantity > 1
          ? 'quantity_reduced'
          : 'ok';
      return json({
        items: [
          {
            subProductId: 'listing',
            sizeId: 'size',
            status,
            currentPrice: available ? 29000 : 28500,
            maxQuantity: available ? 1 : 0,
          },
        ],
      });
    }
    if (pathname === '/api/orders' && options?.method === 'POST')
      return json({
        order: { _id: 'order', orderNumber: 'DH-TEST', totalAmount: 29000 },
      });
    throw new Error(`Unexpected request to ${pathname}`);
  });
  vi.stubGlobal('fetch', request);
  render(<OrderBuilder />);

  fireEvent.click(screen.getByRole('button', { name: 'Add a product' }));
  fireEvent.change(screen.getByPlaceholderText(/add a line note/i), {
    target: { value: 'Wrap as a gift' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Select from catalogue…' })
  );
  const card = await screen.findByRole('article', { name: product.name });
  fireEvent.click(within(card).getByRole('button', { name: 'Add to order' }));
  const tenant = await screen.findByRole('dialog', {
    name: 'Offered by 1 tenant',
  });
  fireEvent.click(within(tenant).getByRole('button', { name: 'Add' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));

  expect(screen.getAllByPlaceholderText(/add a line note/i)).toHaveLength(1);
  await screen.findByText(/out of stock/);
  await screen.findByText(/14 km by road/);
  fireEvent.click(screen.getByRole('button', { name: 'Edit delivery fee' }));
  fireEvent.change(
    screen.getByRole('spinbutton', { name: /manual delivery fee/i }),
    { target: { value: '0' } }
  );
  const submit = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Create order',
  });
  expect(submit.disabled).toBe(true);
  available = true;
  const row = screen.getByText(product.name).closest('tr')!;
  const quantity = within(row).getByRole<HTMLInputElement>('spinbutton');
  fireEvent.change(quantity, { target: { value: '2' } });
  await waitFor(() => expect(submit.disabled).toBe(false));
  expect(quantity.value).toBe('1');
  expect(row.textContent).toContain('29,000');
  fireEvent.click(submit);

  await screen.findByRole('heading', { name: 'Order DH-TEST created' });
  const posted = request.mock.calls.find(
    ([url]) => new URL(url).pathname === '/api/orders'
  )?.[1];
  expect(posted?.headers).toHaveProperty(
    'Idempotency-Key',
    expect.stringMatching(/^wa-/)
  );
  expect(JSON.parse(String(posted?.body))).toMatchObject({
    items: [
      { subProductId: 'listing', sizeId: 'size', quantity: 1, price: 29000 },
    ],
    shipping: { coordinates: { latitude: 6.6, longitude: 3.4 } },
    shippingFee: 0,
    total: 29000,
    manualOrder: {
      customerId: 'customer',
      deliveryFeeOverride: 0,
      printLines: [{ description: 'Wrap as a gift', productIndex: 0 }],
    },
  });
});

it('reopens a legacy quotation in the shared builder and PATCHes the same reference', async () => {
  const quote = {
    _id: 'saved-quote', revision: 2, createdAt: '2026-11-20T08:00:00Z',
    customer: { fullName: 'Ada', email: '', phone: '' },
    lines: [{ lineType: 'product' as const, productName: 'Woodford Reserve', quantity: 1, unitPrice: 29000 }],
    shippingFee: 0, subtotal: 29000, total: 29000,
  };
  const unrelatedDraft = JSON.stringify({ customer: { firstName: 'Other' }, lines: [] });
  sessionStorage.setItem('dh:wa-builder-draft-v2', unrelatedDraft);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const { pathname } = new URL(url);
    let data: unknown = { customers: [] };
    if (pathname === '/api/subproducts') data = {
      subProducts: [{ _id: 'listing', product: { _id: 'product', name: 'Woodford Reserve' } }],
      pagination: { total: 1 },
    };
    if (pathname.endsWith('/catalogue/offers')) data = { offers: [{
      productId: 'product', subProductId: 'listing', tenantId: 'tenant', tenantName: 'Wyn City',
      sizes: [{ sizeId: 'size', displayName: '70cl', availableStock: 1, marketplacePrice: 29000 }],
    }] };
    if (pathname.endsWith('/catalogue/validate')) data = { items: [{
      subProductId: 'listing', sizeId: 'size', status: 'quantity_reduced', maxQuantity: 1, currentPrice: 29000,
    }] };
    return new Response(JSON.stringify({ success: true, data }));
  }));
  const get = vi.spyOn(whatsappOrderService, 'getQuotation').mockResolvedValue({ quote });
  const update = vi.spyOn(whatsappOrderService, 'updateQuotation').mockImplementation(async (_token, _id, revision, draft) => ({
    quote: { ...quote, ...draft, revision: revision + 1 },
  }));
  const create = vi.spyOn(whatsappOrderService, 'createOrder');
  render(<EditQuotationView id="saved-quote" />);

  await screen.findByRole('heading', { name: 'Quotation lines' });
  expect(screen.getByRole('heading', { name: 'Edit quotation' })).toBeTruthy();
  expect(get).toHaveBeenCalledWith('staff-token', 'saved-quote', expect.any(AbortSignal));
  expect(screen.getByRole('button', { name: 'Match catalogue product' })).toBeTruthy();
  expect(screen.getByDisplayValue('Woodford Reserve')).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: /manual delivery fee/i }).value).toBe('0');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Create order' }).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByRole('button', { name: 'Changes saved' });
  expect(update).toHaveBeenCalledWith('staff-token', 'saved-quote', 2, expect.objectContaining({
    customerId: null,
    customer: expect.objectContaining({ fullName: 'Ada', email: '', phone: '' }),
    lines: [expect.objectContaining({ productName: 'Woodford Reserve', quantity: 2, unitPrice: 29000 })],
    shippingFee: 0,
  }));

  fireEvent.change(screen.getByLabelText('Unit price (₦)'), { target: { value: '28500.50' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByRole('button', { name: 'Changes saved' });
  expect(update).toHaveBeenLastCalledWith('staff-token', 'saved-quote', 3, expect.objectContaining({
    lines: [expect.objectContaining({ unitPrice: 28500.5 })],
  }));
  fireEvent.click(screen.getByRole('button', { name: 'Match catalogue product' }));
  const offer = await screen.findByRole('article', { name: 'Woodford Reserve' });
  fireEvent.click(within(offer).getByRole('button', { name: 'Add to order' }));
  const picker = await screen.findByRole('dialog', { name: 'Offered by 1 tenant' });
  fireEvent.click(within(picker).getByRole('button', { name: 'Add' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  await screen.findByRole('button', { name: /use .*29,000 order price/i });
  expect(screen.getAllByLabelText('Quantity')).toHaveLength(1);
  expect(screen.getByLabelText<HTMLInputElement>('Quantity').value).toBe('2');
  expect(screen.getByLabelText<HTMLInputElement>('Unit price (₦)').valueAsNumber).toBe(28500.5);
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByRole('button', { name: 'Changes saved' });
  expect(update).toHaveBeenLastCalledWith('staff-token', 'saved-quote', 4, expect.objectContaining({
    lines: [expect.objectContaining({ subProductId: 'listing', sizeId: 'size', quantity: 2, unitPrice: 28500.5 })],
  }));
  expect(create).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('dh:wa-builder-draft-v2')).toBe(unrelatedDraft);
});
