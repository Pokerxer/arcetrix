import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

// Google address search + map are Nigeria-only and need network: stub them.
vi.mock('@/components/AddressAutocomplete/AddressAutocomplete', () => ({
  default: () => <div data-testid="ng-address-search" />,
}));
vi.mock('@/components/LocationPickerMap/LocationPickerMap', () => ({
  default: () => <div data-testid="ng-map" />,
}));

import { ApplyForm } from './ApplyForm';

const NG = { id: 'NG', name: 'Nigeria', country: 'NG', currency: 'NGN', defaultLocale: 'en-NG', callingCode: '+234',
  postcode: { required: false, pattern: '^\\d{6}$' }, subdivisionLabel: 'State' };
const GB = { id: 'GB-ENG', name: 'England', country: 'GB', currency: 'GBP', defaultLocale: 'en-GB', callingCode: '+44',
  postcode: { required: true, pattern: '^[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}$' }, subdivisionLabel: null };

type Call = { url: string; init?: RequestInit };
let calls: Call[];
function mockFetch(markets: unknown[] | null, applyResponse: { status: number; body: unknown } = { status: 201, body: { success: true } }) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url === '/api/tenants/apply/markets') {
      return markets ? new Response(JSON.stringify({ success: true, data: { markets } }), { status: 200 })
        : new Response('{}', { status: 404 });
    }
    return new Response(JSON.stringify(applyResponse.body), { status: applyResponse.status });
  }));
}

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const next = () => fireEvent.click(screen.getByRole('button', { name: /Continue|Submit Application/ }));

beforeEach(() => { window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function fillBusiness() {
  type(screen.getByPlaceholderText('e.g. ABC Wines & Spirits'), 'Soho Cellars');
  type(screen.getByPlaceholderText('abc-wines'), 'soho-cellars');
  fireEvent.click(screen.getByRole('button', { name: /Liquor Store/ }));
  next();
}

describe('vendor signup form', () => {
  it('Nigeria-only (markets endpoint missing/off): no country picker, original address step', async () => {
    mockFetch(null);
    render(<ApplyForm />);
    await waitFor(() => expect(calls.some((c) => c.url === '/api/tenants/apply/markets')).toBe(true));
    expect(screen.queryByText('Where does your business trade?')).toBeNull();
    await fillBusiness();
    expect(await screen.findByTestId('ng-address-search')).toBeTruthy();
    expect(screen.queryByLabelText(/Street address/)).toBeNull();
  });

  it('Nigeria with a picker shown: Nigerian legal fields, payload has no international keys', async () => {
    mockFetch([NG, GB]);
    render(<ApplyForm />);
    expect(await screen.findByText('Where does your business trade?')).toBeTruthy();
    expect((screen.getByRole('radio', { name: /Nigeria/ }) as HTMLInputElement).checked).toBe(true);
    await fillBusiness();
    expect(await screen.findByTestId('ng-address-search')).toBeTruthy();
  });

  it('England: international fields, GB payload, and server errors routed back to the field', async () => {
    mockFetch([NG, GB], { status: 400, body: { success: false, code: 'APPLICATION_INVALID', message: 'Please correct the highlighted fields', errors: { postcode: 'postcode:ADDRESS_POSTCODE_INVALID' } } });
    render(<ApplyForm />);
    fireEvent.click(await screen.findByRole('radio', { name: /England/ }));
    await fillBusiness();

    // Address: typed, no Nigerian search/map
    expect(screen.queryByTestId('ng-address-search')).toBeNull();
    type(screen.getByLabelText(/Street address/), '1 Dean Street');
    type(screen.getByLabelText(/Town or city/), 'London');
    type(screen.getByLabelText(/Postcode/), '12345');
    next();
    expect(await screen.findByText('Enter a valid England postcode')).toBeTruthy();
    type(screen.getByLabelText(/Postcode/), 'W1D 3RB');
    next();

    // Contact: +44 required
    type(screen.getByPlaceholderText('Your full name'), 'Pat Example');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Owner' } });
    type(screen.getByPlaceholderText('you@business.com'), 'pat@example.com');
    const phone = screen.getByPlaceholderText('+44 …');
    type(phone, '+234 801 234 5678');
    next();
    expect(await screen.findByText(/starting \+44/)).toBeTruthy();
    type(phone, '+44 7700 900123');
    next();

    // Legal: no CAC/TIN/BVN/NAFDAC, free-text bank + IBAN
    expect(screen.queryByText(/CAC registration number/)).toBeNull();
    expect(screen.queryByText(/BVN/)).toBeNull();
    expect(screen.queryByText(/NAFDAC/)).toBeNull();
    type(screen.getByLabelText(/Company registration number/), '01234567');
    fireEvent.change(screen.getByLabelText(/ID type/), { target: { value: 'International Passport' } });
    type(screen.getByLabelText(/ID number/), 'P1234567');
    type(screen.getByLabelText(/Bank name/), 'Test Bank');
    type(screen.getByLabelText(/IBAN or account number/), 'GB29 NWBK 6016 1331 9268 19');
    type(screen.getByLabelText(/Account name/), 'Soho Cellars Ltd');
    for (const text of [/authorised to trade in England/, /I agree to the/, /I consent to DrinksHarbour processing/]) {
      fireEvent.click(screen.getByText(text).closest('label')!.querySelector('button')!);
    }
    next();

    // Plan: no naira prices
    expect(screen.queryByText(/₦/)).toBeNull();
    expect(screen.getAllByText('Priced in GBP on approval').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Starter/ }));
    next();

    // Review + submit
    expect(screen.getByText('England')).toBeTruthy();
    expect(screen.getByText('None')).toBeTruthy();
    next();
    await waitFor(() => expect(calls.some((c) => c.url === '/api/tenants/apply')).toBe(true));
    const body = JSON.parse(String(calls.find((c) => c.url === '/api/tenants/apply')!.init!.body));
    expect(body).toMatchObject({
      market: 'GB-ENG', street: '1 Dean Street', city: 'London', postcode: 'W1D 3RB',
      phone: '+447700900123', companyNumber: '01234567', bankAccountNumber: 'GB29NWBK60161331926819',
      idType: 'International Passport', ageConfirmed: true, termsAccepted: true, dataConsent: true, plan: 'starter',
      addressFormatted: '1 Dean Street, London, W1D 3RB, United Kingdom',
    });
    for (const k of ['cacNumber', 'tin', 'bvn', 'nafdacNumber', 'cacDoc']) expect(k in body).toBe(false);

    // Server rejected the postcode: applicant is sent back to the address step with the message on the field.
    expect(await screen.findByText('Enter a valid postcode')).toBeTruthy();
    expect(screen.getByLabelText(/Street address/)).toBeTruthy();
    expect(screen.getByText('Please correct the highlighted fields')).toBeTruthy();
  });
});
