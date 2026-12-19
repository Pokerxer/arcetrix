import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MarketProvider } from '@/context/MarketContext';
import { MarketSwitcher } from './MarketSwitcher';
import { MarketSwitcherPanel } from './MarketSwitcherPanel';
import AdvertisedPrice from '@/components/beverage/AdvertisedPrice';
import { LEGACY_NG, LEGACY_PREFERENCE, type StorefrontMarket, type StorefrontPreference } from '@/lib/market/market';

const GB: StorefrontMarket = { id: 'GB-ENG', name: 'England', country: 'GB', currency: 'GBP', defaultLocale: 'en-GB', languages: ['en'], preview: true };
const IT: StorefrontMarket = { id: 'IT-MI', name: 'Milan', country: 'IT', currency: 'EUR', defaultLocale: 'it-IT', languages: ['en', 'it'], preview: true };
const on = (market: StorefrontMarket, lang: StorefrontPreference['lang'] = 'en'): StorefrontPreference =>
  ({ enabled: true, markets: [LEGACY_NG, GB, IT], market, lang, fx: { base: 'NGN', rates: { NGN: 1, GBP: 0.000576, EUR: 0.000685 }, fetchedAt: '2026-12-17T00:02:32.000Z', source: 'test' } });
const offer = { price: 25, originalPrice: null, sizeLabel: '75cl', sizeId: 's', isFrom: true, currencySymbol: '₦' };

afterEach(() => { cleanup(); document.cookie = 'dh_market=; max-age=0; path=/'; document.cookie = 'dh_lang=; max-age=0; path=/'; });

describe('storefront market menu', () => {
  it('renders nothing with the international flag off (Nigeria unchanged)', () => {
    const { container } = render(<MarketProvider value={LEGACY_PREFERENCE}><MarketSwitcher /></MarketProvider>);
    expect(container.innerHTML).toBe('');
  });

  it('shows language and currency on the trigger and opens the Amazon-style panel', () => {
    render(<MarketProvider value={on(GB)}><MarketSwitcher /></MarketProvider>);
    const trigger = screen.getByRole('button', { name: 'Change country, language or currency' });
    expect(trigger.textContent).toContain('GBP');
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('You are shopping in England.')).toBeTruthy();
    expect(within(dialog).getByText('GBP (£)')).toBeTruthy();
    expect(within(dialog).queryByText('Italiano')).toBeNull();
    expect(within(dialog).getByRole('option', { name: 'England (Preview)' })).toBeTruthy();
  });

  it('changing country offers that market’s languages and saves both cookies', () => {
    let saved = 0;
    render(<MarketProvider value={on(GB)}><MarketSwitcherPanel onClose={() => {}} onSaved={() => { saved++; }} /></MarketProvider>);
    fireEvent.change(screen.getByLabelText('Country/Region'), { target: { value: 'IT-MI' } });
    expect(screen.getByText('EUR (€)')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Italiano/));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(saved).toBe(1);
    expect(document.cookie).toContain('dh_market=IT-MI');
    expect(document.cookie).toContain('dh_lang=it');
  });

  it('panel text follows the chosen language', () => {
    render(<MarketProvider value={on(IT, 'it')}><MarketSwitcherPanel onClose={() => {}} /></MarketProvider>);
    expect(screen.getByText('Paese, lingua e valuta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Salva modifiche' })).toBeTruthy();
  });
});

describe('prices follow the market, converted with live rates', () => {
  it('Nigeria keeps the legacy naira rendering', () => {
    const { container } = render(<MarketProvider value={LEGACY_PREFERENCE}><AdvertisedPrice offer={{ ...offer, price: 8200 }} /></MarketProvider>);
    expect(container.textContent).toBe('From ₦8,200· 75cl');
  });
  it('England shows pounds for the retailer’s own amount', () => {
    const { container } = render(<MarketProvider value={on(GB)}><AdvertisedPrice offer={offer} /></MarketProvider>);
    expect(container.textContent).toBe('From £25.00· 75cl');
  });
  it('England converts a naira price with the live rate', () => {
    const { container } = render(<MarketProvider value={on(GB)}><AdvertisedPrice offer={{ ...offer, price: 50000, currency: 'NGN' }} /></MarketProvider>);
    expect(container.textContent).toBe('From £28.80· 75cl');
  });
  it('England with no rate shows naira as naira, never relabelled', () => {
    const noFx = { ...on(GB), fx: null };
    const { container } = render(<MarketProvider value={noFx}><AdvertisedPrice offer={{ ...offer, price: 50000, currency: 'NGN' }} /></MarketProvider>);
    expect(container.textContent?.replace(/\s/g, ' ')).toBe('From NGN 50,000· 75cl');
  });
});
