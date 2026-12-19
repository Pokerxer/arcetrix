'use client';

import { checkoutAttemptKey, finishCheckoutAttempt } from '@/lib/checkoutAttempt.mjs';
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Icon from 'react-icons/pi';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '@/context/AuthContext';
import { useCart, getEffectiveUnitPrice } from '@/context/CartContext';
import CouponComponent from '@/components/Coupon/Coupon';
import PaymentHandler from '@/components/Payment/PaymentHandler';
import { API_URL } from '@/lib/api';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { readAttribution } from '@/lib/attribution';
import { fireBeginCheckout } from '@/lib/pixels';
import { beginCheckoutEvent, gtagEvent, type GTagItem } from '@/lib/gtag';
import AddressAutocomplete, { type AddressDetails } from '@/components/AddressAutocomplete/AddressAutocomplete';
import LocationPickerMap from '@/components/LocationPickerMap/LocationPickerMap';
import PlacementBanner from '@/components/Banner/PlacementBanner';
import FirstOrderPerkBanner from '@/components/Banner/FirstOrderPerkBanner';
import { ABUJA_DELIVERY_ELIGIBILITY, ELSEWHERE_DELIVERY_WINDOW } from '@/lib/deliveryCopy';
import { describeDeliveryLine, type FirstOrderPerk } from 'commerce-core';
import DeliveryTopUp from '@/components/Merchandising/DeliveryTopUp';
import { useTenant } from '@/context/TenantContext';
import CheckoutGiftSection, { useGiftPackaging } from '@/components/Checkout/CheckoutGiftSection';
import DeliveryEta from '@/components/Checkout/DeliveryEta';
import DeliveryOptionPicker, { type DeliveryOptionType, type DeliveryOptionQuote } from '@/components/Checkout/DeliveryOptionPicker';
import CheckoutTrustPolicy from '@/components/Checkout/CheckoutTrustPolicy';
import CheckoutPickupOption from '@/components/Checkout/pickup/CheckoutPickupOption';
import { loadGuestAddressDraft, saveGuestAddressDraft } from '@/lib/guestAddress';
import { clearGiftMessage, giftCheckoutPath, readGiftMessage } from '@/lib/giftCartDraft';
import { visibleSizeLabel } from '@/lib/visibleSizeLabel';
import { useMarket } from '@/context/MarketContext';
import { lagosTodayISO, validateGiftDetails, buildGiftPayload, type GiftDetails, type GiftFieldErrors, type GiftPayload } from '@/lib/giftCheckout';

// ─── Types ────────────────────────────────────────────────────────────────────

const FREE_DELIVERY_THRESHOLD = 2_000_000;

const wholeNaira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
const fractionalNaira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const roundToKobo = (amount: number) => Math.round(amount * 100) / 100;
const legacyFmt = (amount: number) => {
  const rounded = roundToKobo(amount);
  return (Number.isInteger(rounded) ? wholeNaira : fractionalNaira).format(rounded);
};

interface ShippingRate {
  /** What the customer pays — already net of any first-order waiver. */
  fee: number;
  /** The fee before the waiver. Sent back on the order so the server can
   *  recompute the waiver without it compounding on an already-discounted fee. */
  baseFee?: number;
  firstOrderPerk?: FirstOrderPerk;
  zone: string;
  label: string;
  deliveryDaysMin: number;
  deliveryDaysMax: number;
  isFree: boolean;
  remaining: number;
  source?: 'google' | 'zone' | 'parcel';
  routeType?: 'direct' | 'single-vendor' | 'multi-vendor';
  stops?: number;
  distanceKm?: number;
  /** The delivery option this quote prices ('parcel' quotes only). */
  optionType?: string;
  /** Every option the server priced, so the customer can choose. */
  options?: DeliveryOptionQuote[];
}

interface FormData {
  firstName: string; lastName: string; email: string; phone: string;
  address: string; lga: string; state: string; zipCode: string; country: string;
}
type FormErrors = Partial<Record<keyof FormData, string>>;

// Map display names → package-compatible names for API calls
function toApiState(state: string): string {
  if (!state) return '';
  if (/^fct/i.test(state) || /abuja/i.test(state)) return 'Federal Capital Territory';
  return state;
}

// OPay is only shown when its gateway probe confirms availability. Wallet
// and gift card eligibility can also depend on the customer's quoted total.
const PAYMENT_METHODS = [
  { id: 'wallet',        name: 'DH Wallet',  description: 'Pay instantly from your DrinksHarbour balance', icon: Icon.PiWalletBold,      badge: 'Instant' },
  { id: 'gift_card',     name: 'Gift Card',  description: 'Redeem a DrinksHarbour gift card code',         icon: Icon.PiGiftBold,        badge: null },
  { id: 'bank_transfer', name: 'Card or Bank Transfer', description: 'Pay securely with Korapay',           icon: Icon.PiBankBold,        badge: null },
  { id: 'opay',          name: 'OPay',       description: 'Continue to OPay to pay securely',              icon: Icon.PiShieldCheckBold, badge: null },
] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number]['id'] | 'card' | 'cash_on_delivery';

// ─── Input field ─────────────────────────────────────────────────────────────

const inputCls = (err?: string) =>
  `w-full px-4 py-2.5 border rounded-xl text-sm outline-none transition-all ${
    err
      ? 'border-red-400 bg-red-50 focus:border-red-500 focus:ring-2 focus:ring-red-100'
      : 'border-gray-200 bg-gray-50 focus:bg-white focus:border-red-400 focus:ring-2 focus:ring-red-100'
  }`;

// Per-field validators: the single source for submit-time validation AND
// blur-time validation, so an error appears as the customer leaves a bad
// field and disappears the moment the field becomes valid (audit friction
// pattern 3). Key order matters — it is also the focus order after a failed
// submit.
const FIELD_VALIDATORS: Partial<Record<keyof FormData, (f: FormData) => string | undefined>> = {
  firstName: f => f.firstName.trim() ? undefined : 'Enter your first name.',
  lastName:  f => f.lastName.trim() ? undefined : 'Enter your last name.',
  email: f => {
    if (!f.email.trim()) return 'Enter your email address — your receipt and order updates are sent here.';
    return /\S+@\S+\.\S+/.test(f.email) ? undefined : 'Enter a valid email address, e.g. you@example.com.';
  },
  phone:   f => f.phone.trim()   ? undefined : 'Enter the phone number you used at checkout so the delivery driver can reach you.',
  address: f => f.address.trim() ? undefined : 'Enter your delivery address — estate, street or landmark.',
  state:   f => f.state.trim()   ? undefined : 'Select your state.',
  lga:     f => f.lga.trim()     ? undefined : 'Select your delivery area (LGA).',
};

function Field({ label, name, type = 'text', placeholder, required = true, icon: Ic, value, error, onChange, onBlur, inputMode, autoComplete }: {
  label: string; name: string; type?: string; placeholder?: string; required?: boolean;
  icon?: React.ElementType; value: string; error?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
}) {
  const inputId = `checkout-${name}`;
  const errorId = `checkout-${name}-error`;
  return (
    <div>
      <label htmlFor={inputId} className="text-xs font-semibold text-gray-600 mb-1.5 block">
        {label}{' '}
        {required
          ? <span className="text-red-500">*</span>
          : <span className="text-gray-400 font-normal">(optional)</span>}
      </label>
      <div className="relative">
        {Ic && <Ic size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />}
        <input
          id={inputId}
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          inputMode={inputMode}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          placeholder={placeholder}
          className={`${inputCls(error)} ${Ic ? 'pl-10' : ''}`}
        />
      </div>
      {error && <p id={errorId} role="alert" className="mt-1 text-xs text-red-500 flex items-center gap-1"><Icon.PiWarningCircleBold size={11} />{error}</p>}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const router = useRouter();
  const { t, international, market, formatPrice: marketPrice } = useMarket();
  const fmt = (amount: number) => marketPrice(amount, legacyFmt);
  const { isMainSite } = useTenant();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { cartState, cartStatus, clearCartEverywhere, syncCartToServer, validateCartItems, applyValidationUpdates } = useCart();

  const [mounted,         setMounted]         = useState(false);
  const [isLoading,       setIsLoading]       = useState(false);
  const [error,           setError]           = useState('');
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod | null>(null);
  /** OPay renders only when its gateway probe answers "enabled" — never as a
   *  disabled row, and never before the probe answers (no flash of a broken
   *  method). */
  const [opayAvailability, setOpayAvailability] = useState<'checking' | 'enabled' | 'disabled'>('checking');
  const [previousPaymentUrl, setPreviousPaymentUrl] = useState('');
  const canPayWithOpay = isMainSite && opayAvailability === 'enabled';

  useEffect(() => {
    if (!isMainSite) return;
    const controller = new AbortController();
    fetch('/api/payments/opay/availability', { signal: controller.signal })
      .then(async (response) => response.ok && (await response.json()).enabled === true)
      .then((enabled) => setOpayAvailability(enabled ? 'enabled' : 'disabled'))
      .catch(() => setOpayAvailability('disabled'));
    return () => controller.abort();
  }, [isMainSite]);
  const [couponDiscount,  setCouponDiscount]  = useState(0);
  const [wallet, setWallet] = useState<{ userId: string; balance: number } | null>(null);
  const walletUserId = user?._id;
  const [giftCardCode,    setGiftCardCode]    = useState('');
  const [giftCardInfo,    setGiftCardInfo]    = useState<{ balance: number; cardNumber: string | null } | null>(null);
  const [giftCardChecking, setGiftCardChecking] = useState(false);
  const [giftCardError,   setGiftCardError]   = useState('');
  const [appliedCoupon,   setAppliedCoupon]   = useState('');
  const [showStripeForm,  setShowStripeForm]  = useState(false);
  const [stripeData,      setStripeData]      = useState<{ clientSecret: string; paymentIntentId: string } | null>(null);
  const [addressDetails,  setAddressDetails]  = useState<AddressDetails | null>(null);
  const [savedAddresses,  setSavedAddresses]  = useState<any[]>([]);
  const [selectedAddrId,  setSelectedAddrId]  = useState<string | null>(null);

  // LGA state
  const [lgaList,         setLgaList]         = useState<string[]>([]);
  const [lgaLoading,      setLgaLoading]      = useState(false);
  const [shippingRate,    setShippingRate]     = useState<ShippingRate | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingQuoteKey, setShippingQuoteKey] = useState('');
  /** True when the last quote attempt failed outright (network or server
   *  error) — the pay button must explain why it is still locked instead of
   *  sitting on "Calculating delivery…" forever. */
  const [shippingQuoteFailed, setShippingQuoteFailed] = useState(false);
  const [shippingQuoteAttempt, retryShippingQuote] = useState(0);
  // The delivery option the customer chose (parcel quotes only): 'doorstep'
  // by default; 'pickup' becomes selectable once the rate table confirms
  // carrier pickup points. The server re-prices the chosen option and its fee
  // is authoritative — the picker and totals here are display-only.
  const [deliveryOption, setDeliveryOption] = useState<DeliveryOptionType>('doorstep');
  const [pickupPoint, setPickupPoint] = useState('');
  const utmRef = useRef(readAttribution());

  // Validation modal state
  const [checkoutValidation, setCheckoutValidation] = useState<Awaited<ReturnType<typeof validateCartItems>>>();
  const [validationIssues, setValidationIssues] = useState<Array<{ name: string; status: string; currentPrice?: number; oldPrice?: number; maxQuantity?: number | null; stockStatus: string }>>([]);
  const [showValidationModal, setShowValidationModal] = useState(false);

  // ── Gift checkout (order-level `gift` object) ──────────────────────────────
  const [giftEnabled,    setGiftEnabled]    = useState(false);
  const [gift,           setGift]           = useState<GiftDetails>({ from: '', to: '', recipientPhone: '', message: '', requestedDeliveryDate: '', packagingRequested: false });
  const [giftErrors,     setGiftErrors]     = useState<GiftFieldErrors>({});
  const [giftSubmitTick, setGiftSubmitTick] = useState(0);
  const giftPackaging    = useGiftPackaging();

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (!isMainSite || query.get('gift') !== '1') return;
    setGiftEnabled(true);
    let message = '';
    try { message = readGiftMessage(sessionStorage, query.get('draft')); } catch { /* Storage may be disabled. */ }
    setGift(current => ({ ...current, message, packagingRequested: query.get('wrap') === '1' }));
  }, [isMainSite]);

  const handleGiftToggle = () => {
    const next = !giftEnabled;
    setGiftEnabled(next);
    if (next) {
      draftLgaRef.current = null;
      if (selectedAddrId) {
        setSelectedAddrId(null);
        setAddressDetails(null);
        setForm(current => ({ ...current, address: '', state: '', lga: '', zipCode: '' }));
      }
      return;
    }
    // Turning the gift off removes the packaging line again.
    if (gift.packagingRequested && giftPackaging.inCart) giftPackaging.setRequested(false);
    setGift(g => ({ ...g, packagingRequested: false }));
    setGiftErrors({});
  };

  // The order-body `gift` object — only when the toggle is on and validation passes.
  const giftPayload: GiftPayload | null = (() => {
    if (!giftEnabled) return null;
    const res = validateGiftDetails(gift, lagosTodayISO());
    return res.ok ? buildGiftPayload(res.value!) : null;
  })();

  /** Submit-time gift validation; on failure sets inline errors and focuses the first invalid field. */
  const validateGift = (): boolean => {
    if (!giftEnabled) { setGiftErrors({}); return true; }
    const res = validateGiftDetails(gift, lagosTodayISO());
    if (res.ok) { setGiftErrors({}); return true; }
    setGiftErrors(res.errors);
    setGiftSubmitTick(t => t + 1);
    return false;
  };

  const [form, setForm] = useState<FormData>({
    firstName: '', lastName: '', email: '', phone: '',
    address: '', lga: '', state: '', zipCode: '', country: 'Nigeria',
  });
  const [errors, setErrors] = useState<FormErrors>({});

  // Default gift "From" to the customer's own name the first time it is known.
  useEffect(() => {
    if (!giftEnabled) return;
    setGift(g => {
      if (g.from.trim()) return g;
      const name = [form.firstName, form.lastName].map(s => (s || '').trim()).filter(Boolean).join(' ');
      return name ? { ...g, from: name } : g;
    });
  }, [giftEnabled, form.firstName, form.lastName]);

  // Fill checkout form from a saved address object
  const applyAddressToForm = useCallback((addr: any) => {
    const parts = (addr.fullName || '').split(' ');
    setSelectedAddrId(addr._id);
    setForm(f => ({
      ...f,
      firstName: parts[0] || f.firstName,
      lastName:  parts.slice(1).join(' ') || f.lastName,
      phone:     addr.phone  || f.phone,
      address:   addr.addressLine1 || f.address,
      state:     addr.state  || f.state,
      lga:       addr.city   || '',   // city field stores LGA
      zipCode:   addr.postalCode || f.zipCode,
    }));
    // Restore saved coordinates onto the map pin if available
    if (addr.coordinates?.lat) {
      setAddressDetails({
        lat: addr.coordinates.lat,
        lon: addr.coordinates.lng ?? addr.coordinates.lon,
        formatted: addr.addressLine1 || '',
        street: addr.addressLine1 || '',
        city: addr.city || '',
        state: addr.state || '',
        postcode: addr.postalCode || '',
        country: addr.country || 'Nigeria',
      });
    } else {
      setAddressDetails(null);
    }
    setErrors({});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading) return;
    setMounted(true);
    if (!isAuthenticated) {
      // Returning guest: prefill from their last checkout on this browser so
      // the address, area and contact details are never re-typed from blank.
      const draft = loadGuestAddressDraft();
      const enteringGiftCheckout = isMainSite && new URLSearchParams(window.location.search).get('gift') === '1';
      if (draft && !enteringGiftCheckout) {
        draftLgaRef.current = draft.lga || null;
        setForm(f => ({
          ...f,
          ...(draft.firstName ? { firstName: draft.firstName } : {}),
          ...(draft.lastName  ? { lastName:  draft.lastName  } : {}),
          ...(draft.email     ? { email:     draft.email     } : {}),
          ...(draft.phone     ? { phone:     draft.phone     } : {}),
          ...(draft.address   ? { address:   draft.address   } : {}),
          ...(draft.state     ? { state:     draft.state     } : {}),
          ...(draft.lga       ? { lga:       draft.lga       } : {}),
          ...(draft.zipCode   ? { zipCode:   draft.zipCode   } : {}),
        }));
        if (draft.coordinates) {
          setAddressDetails({
            lat: draft.coordinates.lat,
            lon: draft.coordinates.lon,
            formatted: draft.address,
            street: draft.address,
            city: draft.lga,
            state: draft.state,
            postcode: draft.zipCode,
            country: draft.country || 'Nigeria',
          });
        }
      }
      return;
    }
    const enteringGiftCheckout = isMainSite && new URLSearchParams(window.location.search).get('gift') === '1';
    // Fetch saved addresses
    fetchWithAuth(`${API_URL}/api/addresses`)
      .then(r => r.json())
      .then(d => {
        const raw: any[] = d.data?.addresses || d.addresses || [];
        setSavedAddresses(raw);
        // Auto-select default shipping address
        const def = raw.find((a: any) => a.isDefaultShipping) || raw[0];
        if (def && !enteringGiftCheckout) applyAddressToForm(def);
      })
      .catch(() => {});
  }, [authLoading, isAuthenticated, isMainSite, applyAddressToForm]);

  useEffect(() => {
    setWallet(null);
    if (authLoading || !isAuthenticated || !walletUserId) return;
    const controller = new AbortController();
    fetchWithAuth(`${API_URL}/api/wallet`, { signal: controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        const balance = d?.data?.balance;
        if (!controller.signal.aborted && d?.success && typeof balance === 'number' && Number.isFinite(balance)) {
          setWallet({ userId: walletUserId, balance });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authLoading, isAuthenticated, walletUserId]);

  // Persist the guest's checkout details as they type, so the next visit
  // opens prefilled. Signed-in customers have server-side saved addresses
  // instead. Fields emptied by the gift toggle are not saved over a good
  // draft — the guard below keeps the last complete-enough entry.
  useEffect(() => {
    if (!mounted || isAuthenticated) return;
    const hasAnything = [form.address, form.state, form.lga, form.firstName, form.lastName, form.email, form.phone]
      .some(value => value.trim());
    if (!hasAnything) return;
    saveGuestAddressDraft({
      firstName: form.firstName, lastName: form.lastName,
      email: form.email, phone: form.phone,
      address: form.address, lga: form.lga, state: form.state,
      zipCode: form.zipCode, country: form.country,
      coordinates: addressDetails ? { lat: addressDetails.lat, lon: addressDetails.lon } : null,
    });
  }, [mounted, isAuthenticated, form, addressDetails]);

  // The error banner renders above the form; when payment init fails the user
  // is usually scrolled down at the pay button and sees nothing happen.
  useEffect(() => {
    if (error) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [error]);

  useEffect(() => {
    if (!user) return;
    setForm(f => ({
      ...f,
      firstName: user.firstName || f.firstName,
      lastName: user.lastName || f.lastName,
      email: user.email || f.email,
      phone: user.phone || user.phoneNumber || f.phone,
    }));
  }, [user]);

  // ── Fire begin_checkout GA4 event ──────────────────────────────────────────
  const beginCheckoutFired = useRef(false);
  useEffect(() => {
    if (!mounted || cartState.cartArray.length === 0 || beginCheckoutFired.current) return;
    beginCheckoutFired.current = true;
    const items: GTagItem[] = cartState.cartArray.map((item) => ({
      item_id: item.sku ?? item.slug ?? item._id ?? item.id,
      item_name: item.name,
      item_category: item.category?.name ?? item.type,
      item_variant: item.selectedSize || undefined,
      price: item.price,
      quantity: item.quantity,
    }));
    beginCheckoutEvent({ items });
    fireBeginCheckout({
      value: cartState.cartArray.reduce((sum, item) => sum + getEffectiveUnitPrice(item) * (item.quantity || 1), 0),
      currency: 'NGN',
      num_items: cartState.cartArray.reduce((sum, item) => sum + (item.quantity || 1), 0),
    });
  }, [mounted, cartState.cartArray]);

  const shippingInfoFired = useRef(false);
  useEffect(() => {
    if (!mounted || !shippingRate || cartState.cartArray.length === 0 || shippingInfoFired.current) return;
    shippingInfoFired.current = true;
    gtagEvent('add_shipping_info', {
      currency: 'NGN',
      value: subtotal,
      shipping_tier: shippingRate?.zone || 'standard',
      shipping: shippingRate?.fee || 0,
      items: cartState.cartArray.map(i => ({ item_id: i.sku ?? i.slug ?? i._id ?? i.id, item_name: i.name, price: i.price, quantity: i.quantity })),
    });
  }, [mounted, shippingRate, cartState.cartArray]);

  // ── Fetch LGA list when state changes ────────────────────────────────────
  useEffect(() => {
    if (!form.state) { setLgaList([]); setShippingRate(null); setShippingQuoteFailed(false); return; }
    setLgaLoading(true);
    setForm(f => ({ ...f, lga: '' }));
    setShippingRate(null);
    setShippingQuoteFailed(false);
    // Availability of park pickup is per destination — the choice resets with
    // it so a stale selection can never ride into the next quote.
    setDeliveryOption('doorstep');
    setPickupPoint('');
    fetch(`${API_URL}/api/shipping/lgas?state=${encodeURIComponent(toApiState(form.state))}`)
      .then(r => r.json())
      .then(d => setLgaList(d.success ? d.data : []))
      .catch(() => setLgaList([]))
      .finally(() => setLgaLoading(false));
  }, [form.state]);

  // ── Calculate shipping whenever state, LGA, subtotal, or address changes ──
  // Subtotal MUST use the same price source as the line rows and the
  // submitted items: getEffectiveUnitPrice (live sale/pack pricing). The
  // cart's stored `item.price` is a snapshot from add-to-cart time — when
  // the platform reprices an item, this summary showed one total while every
  // line on the same page showed another. Each line is rounded the same way
  // the order write rounds itemSubtotal, so the total shown here matches the
  // total the server resolves — to the kobo, which the payment-initialisation
  // guard now requires.
  const subtotal = cartState.cartArray.reduce(
    (s, i) => s + roundToKobo(getEffectiveUnitPrice(i) * (i.quantity || 1)),
    0,
  );

  // Unique vendor IDs across all cart items (for multi-vendor route pricing)
  const vendorIds = [...new Set(
    cartState.cartArray
      .map(i => i.selectedVendorId || i.tenantId)
      .filter(Boolean)
  )];

  const vendorKey = vendorIds.sort().join(',');
  const shippingDestination = {
    state: form.state,
    lga: form.lga,
    ...(addressDetails && Number.isFinite(addressDetails.lat) && Number.isFinite(addressDetails.lon)
      ? { coordinates: { latitude: addressDetails.lat, longitude: addressDetails.lon } }
      : {}),
  };
  const quoteParams = new URLSearchParams({
    state: shippingDestination.state,
    lga: shippingDestination.lga,
    subtotal: String(subtotal),
    checkout: 'true',
  });
  if (shippingDestination.coordinates) {
    quoteParams.set('lat', String(shippingDestination.coordinates.latitude));
    quoteParams.set('lon', String(shippingDestination.coordinates.longitude));
  }
  if (vendorIds.length >= 2) quoteParams.set('vendors', vendorKey);
  const shippingQuery = quoteParams.toString();
  const useParcelQuote = isMainSite && toApiState(form.state) !== 'Federal Capital Territory';
  const parcelQuoteBody = useParcelQuote ? JSON.stringify({
    destination: { state: form.state, lga: form.lga },
    items: cartState.cartArray.map(item => ({
      subProductId: item.selectedSubProductId,
      sizeId: item.selectedSizeId || null,
      quantity: item.quantity || 1,
    })),
    // Changing the option re-quotes — the payable fee differs per option and
    // the server confirms whatever the customer finally chose.
    option: deliveryOption,
  }) : '';
  const quoteKey = `${shippingQuery}|${vendorKey}|${parcelQuoteBody}|${isAuthenticated}|${shippingQuoteAttempt}`;
  const canQuoteDelivery = cartStatus === 'loaded' && cartState.cartArray.length > 0 && Boolean(form.state && form.lga);

  useEffect(() => {
    if (!canQuoteDelivery) {
      setShippingLoading(false);
      setShippingQuoteFailed(false);
      return;
    }
    const controller = new AbortController();
    setShippingLoading(true);
    setShippingQuoteFailed(false);
    const timer = setTimeout(() => {
      const request = useParcelQuote
        ? fetchWithAuth(`${API_URL}/api/shipping/estimate?checkout=true`, {
            method: 'POST', body: parcelQuoteBody, signal: controller.signal,
            cache: 'no-store', skipAuthRefresh: true,
          })
        : fetchWithAuth(`${API_URL}/api/shipping/calculate?${shippingQuery}`, {
            signal: controller.signal, cache: 'no-store', skipAuthRefresh: true,
          });
      request
        .then(r => r.ok ? r.json() : null)
        .then(d => {
          if (controller.signal.aborted) return;
          if (d?.success) {
            setShippingRate(d.data);
            setShippingQuoteKey(quoteKey);
            setShippingQuoteFailed(false);
          } else {
            setShippingQuoteFailed(true);
            // Self-heal: the server refuses to price a park pickup it cannot
            // confirm — fall back to doorstep instead of leaving the customer
            // with a stuck quote (the body change refires this effect).
            if (useParcelQuote && deliveryOption !== 'doorstep') {
              setDeliveryOption('doorstep');
              setPickupPoint('');
            }
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setShippingQuoteFailed(true);
            if (useParcelQuote && deliveryOption !== 'doorstep') {
              setDeliveryOption('doorstep');
              setPickupPoint('');
            }
          }
        })
        .finally(() => { if (!controller.signal.aborted) setShippingLoading(false); });
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [canQuoteDelivery, parcelQuoteBody, quoteKey, shippingQuery, useParcelQuote, deliveryOption]);

  // ── Derived totals ────────────────────────────────────────────────────────
  const hasCurrentShippingQuote = canQuoteDelivery && !shippingQuoteFailed && shippingQuoteKey === quoteKey;
  // The pay button stays locked until the server-confirmed delivery fee is in
  // hand and the displayed total is final — the customer may never pay a
  // total that predates the delivery quote (audit item 10). The server
  // re-verifies this amount against server-priced items when payment is
  // initialised, so the two can never silently diverge.
  const deliveryFeeResolved = !!shippingRate && hasCurrentShippingQuote && !shippingLoading;
  const shipping    = hasCurrentShippingQuote ? shippingRate?.fee ?? 0 : 0;
  const shippingZone = shippingRate?.label ?? '';
  const sameDayDelivery = shippingRate?.deliveryDaysMin === 0 && shippingRate.deliveryDaysMax === 0;
  const marketplaceDeliveryTiming = sameDayDelivery ? 'Same-day delivery' : shippingRate?.source === 'parcel'
    ? `Est. ${shippingRate.deliveryDaysMin}–${shippingRate.deliveryDaysMax} business days.`
    : toApiState(form.state) === 'Federal Capital Territory'
    ? ABUJA_DELIVERY_ELIGIBILITY
    : ELSEWHERE_DELIVERY_WINDOW;
  const tenantDeliveryEstimate = !isMainSite && shippingRate
    ? sameDayDelivery ? 'Same-day delivery' : `Est. ${shippingRate.deliveryDaysMin}–${shippingRate.deliveryDaysMax} business days`
    : '';
  // The server's verdict on free delivery for a first purchase. `perkLine` is
  // null whenever there is nothing waived, so every use site can fall through
  // to the existing delivery copy.
  const perk        = hasCurrentShippingQuote ? shippingRate?.firstOrderPerk ?? null : null;
  const perkApplied = !!perk?.eligible;
  const perkLine    = describeDeliveryLine(perk);
  const discount  = Math.min(couponDiscount, subtotal);
  const total     = roundToKobo(Math.max(0, subtotal - discount + shipping));

  const storedValueUnavailable = deliveryFeeResolved && (total <= 0 || !Number.isInteger(total));
  const walletBalance = isAuthenticated && !authLoading && wallet && wallet.userId === walletUserId ? wallet.balance : null;
  const walletInsufficient = deliveryFeeResolved && walletBalance !== null && walletBalance < total;
  const canPayWithWallet = deliveryFeeResolved && !storedValueUnavailable && walletBalance !== null && !walletInsufficient;
  const canShowPayment = (method: PaymentMethod) => method === 'opay' ? canPayWithOpay : isAuthenticated || method === 'bank_transfer';
  const canSelectPayment = (method: PaymentMethod) => {
    if (!canShowPayment(method)) return false;
    if (method === 'wallet') return canPayWithWallet;
    if (method === 'gift_card') return !storedValueUnavailable;
    return true;
  };
  const activePayment = selectedPayment && canSelectPayment(selectedPayment)
    ? selectedPayment
    : canPayWithWallet ? 'wallet' : 'bank_transfer';

  // Cart validation is asynchronous. Recheck the stored-value method and
  // quoted amount before sending a debit if checkout changed during validation.
  const storedValuePaymentKey = deliveryFeeResolved && (activePayment === 'wallet' || activePayment === 'gift_card')
    ? JSON.stringify([activePayment, walletUserId, quoteKey, total])
    : null;
  const currentStoredValuePaymentKey = useRef(storedValuePaymentKey);
  useLayoutEffect(() => {
    currentStoredValuePaymentKey.current = storedValuePaymentKey;
    return () => { currentStoredValuePaymentKey.current = null; };
  }, [storedValuePaymentKey]);

  const paymentInfoFired = useRef(false);
  useEffect(() => {
    if (!mounted || !deliveryFeeResolved || cartState.cartArray.length === 0 || paymentInfoFired.current) return;
    if (activePayment !== 'wallet') {
      paymentInfoFired.current = true;
      gtagEvent('add_payment_info', {
        currency: 'NGN',
        value: subtotal,
        payment_type: activePayment,
        items: cartState.cartArray.map(i => ({ item_id: i.sku ?? i.slug ?? i._id ?? i.id, item_name: i.name, price: i.price, quantity: i.quantity })),
      });
    }
  }, [mounted, deliveryFeeResolved, activePayment, subtotal, cartState.cartArray]);

  // ── Form helpers ──────────────────────────────────────────────────────────
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    const key = name as keyof FormErrors;
    setForm(f => ({ ...f, [name]: value }));
    // Clear the error only once the edited value is actually valid — while it
    // is still invalid the message stays so the customer knows what's missing.
    if (errors[key]) {
      const validator = FIELD_VALIDATORS[key];
      const message = validator ? validator({ ...form, [name]: value }) : undefined;
      if (!message) setErrors(p => { const n = { ...p }; delete n[key]; return n; });
    }
  };

  const handleBlurField = (name: keyof FormData) => {
    const validator = FIELD_VALIDATORS[name];
    if (!validator) return;
    const message = validator(form);
    if (!message && !errors[name]) return; // leave pristine fields alone
    setErrors(p => {
      if (message) return { ...p, [name]: message };
      const n = { ...p }; delete n[name]; return n;
    });
  };

  const handleAddressSelect = (address: string, details?: AddressDetails) => {
    setSelectedAddrId(null); // user typed a custom address — clear saved selection
    setAddressDetails(details ?? null);
    setForm(f => ({
      ...f,
      address,
      ...(details?.postcode ? { zipCode: details.postcode } : {}),
      ...(details?.state    ? { state:   matchNigerianState(details.state) } : {}),
      // lga intentionally not auto-set — user must pick from dropdown for accuracy
    }));
  };

  // Called automatically by AddressAutocomplete with the best-match coordinates
  // (even when user hasn't selected from the dropdown). Updates shipping coords
  // without touching form.address — so the customer's typed address is preserved.
  // Called when user pins/drags on the map — always updates address from reverse geocode
  const handleMapLocationChange = useCallback((details: AddressDetails) => {
    setAddressDetails(details);
    setForm(f => ({
      ...f,
      address: details.formatted || details.street || f.address,
      zipCode: details.postcode || f.zipCode,
      ...(details.state ? { state: matchNigerianState(details.state) } : {}),
    }));
    // Clear address validation error when map sets it
    setErrors(prev => { const n = { ...prev }; delete n.address; return n; });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleBestMatch = useCallback((details: AddressDetails | null) => {
    setAddressDetails(prev => {
      // Don't override coords if user already made an explicit selection
      // (explicit selection passes details through handleAddressSelect directly)
      return details;
    });
  }, []);

  // Address autocomplete and map picks cascade into the LGA dropdown when the
  // geocoded city matches a delivery LGA for the chosen state — the customer
  // no longer re-picks the same area the address already describes. A restored
  // guest draft keeps its LGA in draftLgaRef for the same auto-pick, because
  // the state-change effect clears the dropdown before the LGA list loads.
  const draftLgaRef = useRef<string | null>(null);
  useEffect(() => {
    if (form.lga || lgaList.length === 0) return;
    const city = addressDetails?.city?.trim().toLowerCase();
    const draft = draftLgaRef.current?.trim().toLowerCase();
    if (!city && !draft) return;
    const match = lgaList.find(l => {
      const name = l.trim().toLowerCase();
      return (city && name === city) || (draft && name === draft);
    });
    if (match) {
      setForm(f => (f.lga ? f : { ...f, lga: match }));
      draftLgaRef.current = null;
    }
  }, [lgaList, addressDetails, form.lga]);

  // Keep matchNigerianState local since we removed the module-level version
  function matchNigerianState(raw: string): string {
    const s = raw.trim();
    if (/federal capital territory|abuja/i.test(s)) return 'FCT - Abuja';
    const stripped = s.replace(/\s+state$/i, '').trim();
    const STATES = ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
      'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT - Abuja','Gombe','Imo','Jigawa',
      'Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo',
      'Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'];
    return STATES.find(n => n.toLowerCase() === s.toLowerCase())
      || STATES.find(n => n.toLowerCase() === stripped.toLowerCase())
      || STATES.find(n => n.toLowerCase().includes(stripped.toLowerCase()))
      || s;
  }

  const validate = useCallback((): boolean => {
    const e: FormErrors = {};
    for (const key of Object.keys(FIELD_VALIDATORS) as Array<keyof FormData>) {
      const message = FIELD_VALIDATORS[key]?.(form);
      if (message) e[key] = message;
    }
    setErrors(e);
    // Failed submit → focus the first invalid field so the customer never has
    // to hunt for what went wrong (audit friction pattern 4).
    const firstInvalid = (Object.keys(e) as Array<keyof FormData>)[0];
    if (firstInvalid) {
      const el = document.getElementById(`checkout-${firstInvalid}`)
        ?? document.querySelector<HTMLElement>(`form [name="${firstInvalid}"]`);
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return Object.keys(e).length === 0;
  }, [form]);

  // ── Cart item mapping ─────────────────────────────────────────────────────
  const buildItems = () =>
    cartState.cartArray.map(item => ({
      productId:    item.selectedProductId || item.id || item._id,
      name:         item.name,
      price:        getEffectiveUnitPrice(item),
      quantity:     item.quantity || 1,
      sizeId:       item.selectedSizeId    || null,
      subProductId: item.selectedSubProductId || null,
      tenantId:     item.selectedVendorId  || null,
    }));

  const buildShipping = () => ({
    ...shippingDestination,
    address: form.address,
    city: form.lga,   // keep city = lga for backend compat
    zipCode: form.zipCode,
    country: form.country,
    ...(shippingRate ? { shippingZone: shippingRate.zone, shippingLabel: shippingRate.label } : {}),
  });

  const buildShippingInfo = () => shippingRate ? ({
    // The server recomputes the first-order waiver from baseFee, never from the
    // discounted `fee` — otherwise the waiver would be applied twice.
    baseFee:     shippingRate.baseFee ?? shippingRate.fee,
    distanceKm:  shippingRate.distanceKm ?? null,
    routeType:   shippingRate.routeType  ?? null,
    stops:       shippingRate.stops      ?? null,
    daysMin:     shippingRate.deliveryDaysMin ?? null,
    daysMax:     shippingRate.deliveryDaysMax ?? null,
    zone:        shippingRate.zone       ?? null,
    zoneLabel:   shippingRate.label      ?? null,
    isFree:      shippingRate.isFree     ?? false,
    source:      shippingRate.source     ?? null,
    // The delivery option the customer chose — only meaningful on a parcel
    // quote (the server refuses an option on any other pricing path) and the
    // fee it names is re-priced server-side, never trusted from here.
    option:      shippingRate.source === 'parcel' ? deliveryOption : null,
    pickupPoint: shippingRate.source === 'parcel' && deliveryOption === 'pickup' ? (pickupPoint || null) : null,
  }) : null;

  const buildCustomer = () => ({
    firstName: form.firstName, lastName: form.lastName,
    email: form.email, phone: form.phone,
  });

  /**
   * Server-verification context sent with every payment initialisation.
   *
   * The customer's payment is only charged after the server recomputes the
   * total from these items (its own pricing pipeline, coupon rules and
   * delivery-fee floor) and finds it equals the amount the page displays —
   * see services/checkoutAmountGuard.js. Sending the item list instead of
   * just the amount is what keeps a stale cart or stale quote from being
   * charged and then rejected at the order write, after the money moved.
   */
  const buildCheckoutContext = () => ({
    items: cartState.cartArray.map(item => ({
      subProductId: item.selectedSubProductId || null,
      sizeId:       item.selectedSizeId       || null,
      quantity:     item.quantity || 1,
      price:        getEffectiveUnitPrice(item),
    })),
    couponCode:  appliedCoupon || null,
    shipping:    shippingDestination,
    shippingFee: shipping,
    shippingInfo: buildShippingInfo(),
  });

  const paymentStartError = (response: { code?: string; message?: string }, fallback: string) => {
    if (response.code === 'CHECKOUT_DELIVERY_QUOTE_CHANGED') {
      retryShippingQuote(attempt => attempt + 1);
      return new Error('We’re refreshing your delivery quote. Review the updated total before paying.');
    }
    return new Error(response.message || fallback);
  };

  // ── After successful payment: create order ────────────────────────────────
  const createOrderAfterPayment = async (paymentDetails: any) => {
    const res = await fetchWithAuth(`${API_URL}/api/orders`, {
      method: 'POST',
        headers: { 'Idempotency-Key': checkoutAttemptKey(localStorage) },
      body: JSON.stringify({
        customer: buildCustomer(),
        shipping: buildShipping(),
        paymentMethod: activePayment,
        paymentDetails,
        items: buildItems(),
        subtotal,
        shippingFee: shipping,
        shippingInfo: buildShippingInfo(),
        total,
        couponCode: appliedCoupon || undefined,
        ...(giftPayload ? { gift: giftPayload } : {}),
        utmSource: utmRef.current.utmSource,
        utmMedium: utmRef.current.utmMedium,
        utmCampaign: utmRef.current.utmCampaign,
        clickId: utmRef.current.clickId,
        clickIdType: utmRef.current.clickIdType,
        clickIdAt: utmRef.current.clickIdAt,
        status: 'processing',
        paymentStatus: 'paid',
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to create order');
    return data.data?.order?._id || data.data?.order?.id || data.order?._id;
  };

  // ── Stripe ────────────────────────────────────────────────────────────────
  const initStripe = async () => {
    setIsLoading(true);
    setError('');
    try {
      const res  = await fetchWithAuth(`${API_URL}/api/payments/stripe/initialize`, {
        method: 'POST',
        headers: { 'Idempotency-Key': checkoutAttemptKey(localStorage) },
        body: JSON.stringify({
          amount: total, currency: 'ngn',
          metadata: { customerEmail: form.email, customerName: `${form.firstName} ${form.lastName}` },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not initialise card payment');
      setStripeData({ clientSecret: data.data.clientSecret, paymentIntentId: data.data.paymentIntentId });
      setShowStripeForm(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStripeSuccess = async (paymentResult: any) => {
    setIsLoading(true);
    try {
      const orderId = await createOrderAfterPayment({
        method: 'stripe',
        transactionId: paymentResult.paymentIntentId,
        status: 'paid',
        paidAt: new Date().toISOString(),
        amount: total,
      });
      finishCheckoutAttempt(localStorage);
      clearCartEverywhere();
      try { clearGiftMessage(sessionStorage, new URLSearchParams(window.location.search).get('draft')); } catch { /* Storage may be disabled. */ }
      localStorage.setItem('customerEmail', form.email);
      router.push(`/order-confirmation?orderId=${orderId}`);
    } catch (e: any) {
      setError(e.message || 'Payment succeeded but order creation failed. Contact support.');
    } finally {
      setIsLoading(false);
    }
  };

  const initHostedPayment = async (provider: 'korapay' | 'opay') => {
    setIsLoading(true);
    setError('');
    setPreviousPaymentUrl('');
    try {
      const initialize = (attemptKey: string) => fetchWithAuth(`${provider === 'opay' ? '' : API_URL}/api/payments/${provider}/initialize`, {
        method: 'POST',
        ...(isAuthenticated ? {} : { credentials: 'omit', skipAuthHeader: true, skipAuthRefresh: true }),
        headers: { 'Idempotency-Key': attemptKey },
        body: JSON.stringify({
          amount: total, email: form.email,
          metadata: { customerName: `${form.firstName} ${form.lastName}`, customerPhone: form.phone },
          checkout: buildCheckoutContext(),
        }),
      });
      let attemptKey = checkoutAttemptKey(localStorage);
      let res = await initialize(attemptKey);
      let data = await res.json();
      if (res.status === 409 && data.code === 'CHECKOUT_PAYMENT_RESTART') {
        finishCheckoutAttempt(localStorage, attemptKey);
        attemptKey = checkoutAttemptKey(localStorage);
        res = await initialize(attemptKey);
        data = await res.json();
      }
      if (!res.ok) {
        const previous = data.details;
        if (data.code === 'CHECKOUT_PAYMENT_IN_PROGRESS' &&
            (previous?.provider === 'korapay' || previous?.provider === 'opay') &&
            typeof previous.reference === 'string' && localStorage.getItem(`pendingPayment:${previous.reference}`)) {
          const query = new URLSearchParams(previous);
          setPreviousPaymentUrl(`/payment/verify?${query}`);
        }
        throw paymentStartError(data, 'Could not initialise payment');
      }

      const pending = {
        reference: data.data.reference,
        provider,
        attemptKey,
        guest: !isAuthenticated,
        formData: { customer: buildCustomer(), shipping: buildShipping() },
        cartItems: cartState.cartArray,
        subtotal, shippingFee: shipping, shippingInfo: buildShippingInfo(), total,
        couponCode: appliedCoupon,
        // JSON.stringify drops the key entirely when null — no gift, no key.
        gift: giftPayload,
        utmSource: utmRef.current.utmSource,
        utmMedium: utmRef.current.utmMedium,
        utmCampaign: utmRef.current.utmCampaign,
        clickId: utmRef.current.clickId,
        clickIdType: utmRef.current.clickIdType,
        clickIdAt: utmRef.current.clickIdAt,
      };
      localStorage.setItem(`pendingPayment:${pending.reference}`, JSON.stringify(pending));
      window.location.href = data.data.authorizationUrl;

    } catch (e: any) {
      setError(e.message);
      setIsLoading(false);
    }
  };

  // ── COD submit ────────────────────────────────────────────────────────────
  const submitCOD = async () => {
    setIsLoading(true);
    try {
      await syncCartToServer();
      const res  = await fetchWithAuth(`${API_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Idempotency-Key': checkoutAttemptKey(localStorage) },
        body: JSON.stringify({
          customer: buildCustomer(),
          shipping: buildShipping(),
          paymentMethod: 'cash_on_delivery',
          items: buildItems(),
          subtotal, shippingFee: shipping, shippingInfo: buildShippingInfo(), total,
          checkout: buildCheckoutContext(),
          couponCode: appliedCoupon || undefined,
          ...(giftPayload ? { gift: giftPayload } : {}),
          utmSource: utmRef.current.utmSource,
          utmMedium: utmRef.current.utmMedium,
          utmCampaign: utmRef.current.utmCampaign,
          clickId: utmRef.current.clickId,
          clickIdType: utmRef.current.clickIdType,
          clickIdAt: utmRef.current.clickIdAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to place order');
      finishCheckoutAttempt(localStorage);
      clearCartEverywhere();
      try { clearGiftMessage(sessionStorage, new URLSearchParams(window.location.search).get('draft')); } catch { /* Storage may be disabled. */ }
      localStorage.setItem('customerEmail', form.email);
      const orderId = data.data?.order?._id || data.data?.order?.id || data.order?._id;
      if (data.data?.guestAccessToken) localStorage.setItem(`dh:guest-order:${orderId}`, data.data.guestAccessToken);
      router.push(`/order-confirmation?orderId=${orderId}`);
    } catch (e: any) {
      setError(e.message || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Gift card code check ──────────────────────────────────────────────────
  const checkGiftCard = async (code: string) => {
    if (!code.trim()) { setGiftCardInfo(null); setGiftCardError(''); return; }
    setGiftCardChecking(true);
    setGiftCardError('');
    try {
      const res = await fetchWithAuth(`${API_URL}/api/gift-cards/check?code=${encodeURIComponent(code.trim())}`);
      const data = await res.json();
      if (!res.ok || !data.success) { setGiftCardInfo(null); setGiftCardError(data.message || 'Invalid gift card'); return; }
      setGiftCardInfo({ balance: data.data.balance, cardNumber: data.data.cardNumber });
    } catch { setGiftCardError('Could not verify gift card'); }
    finally { setGiftCardChecking(false); }
  };

  // ── Wallet pay ────────────────────────────────────────────────────────────
  const submitWalletPay = async () => {
    setIsLoading(true);
    try {
      const payRes = await fetchWithAuth(`${API_URL}/api/wallet/pay`, {
        method: 'POST',
        headers: { 'Idempotency-Key': checkoutAttemptKey(localStorage) },
        body: JSON.stringify({ amount: total, checkout: buildCheckoutContext() }),
      });
      const payData = await payRes.json();
      if (!payRes.ok || !payData.success) throw paymentStartError(payData, 'Wallet payment failed');

      const orderId = await createOrderAfterPayment({
        method: 'wallet',
        transactionId: payData.data.transactionId,
        status: 'paid',
        paidAt: new Date().toISOString(),
        amount: total,
      });
      finishCheckoutAttempt(localStorage);
      clearCartEverywhere();
      try { clearGiftMessage(sessionStorage, new URLSearchParams(window.location.search).get('draft')); } catch { /* Storage may be disabled. */ }
      localStorage.setItem('customerEmail', form.email);
      router.push(`/order-confirmation?orderId=${orderId}`);
    } catch (e: any) {
      setError(e.message || 'Wallet payment failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Gift card pay ─────────────────────────────────────────────────────────
  const submitGiftCardPay = async () => {
    if (!giftCardCode.trim()) { setError('Enter your gift card code'); return; }
    setIsLoading(true);
    try {
      const payRes = await fetchWithAuth(`${API_URL}/api/gift-cards/pay-checkout`, {
        method: 'POST',
        headers: { 'Idempotency-Key': checkoutAttemptKey(localStorage) },
        body: JSON.stringify({ code: giftCardCode.trim(), amount: total, checkout: buildCheckoutContext() }),
      });
      const payData = await payRes.json();
      if (!payRes.ok || !payData.success) throw paymentStartError(payData, 'Gift card payment failed');

      const orderId = await createOrderAfterPayment({
        method: 'gift_card',
        transactionId: payData.data.transactionId,
        status: 'paid',
        paidAt: new Date().toISOString(),
        amount: total,
      });
      finishCheckoutAttempt(localStorage);
      clearCartEverywhere();
      try { clearGiftMessage(sessionStorage, new URLSearchParams(window.location.search).get('draft')); } catch { /* Storage may be disabled. */ }
      localStorage.setItem('customerEmail', form.email);
      router.push(`/order-confirmation?orderId=${orderId}`);
    } catch (e: any) {
      setError(e.message || 'Gift card payment failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Pre-checkout cart validation ─────────────────────────────────────────
  /**
   * Validates stock & prices before allowing payment to proceed.
   * If issues exist, show the changes before the customer reviews the new total.
   */
  const validateBeforeCheckout = async (proceed: () => Promise<void>) => {
    setIsLoading(true);
    setError('');
    try {
      const results = await validateCartItems({ checkout: true });
      if (!results) {
        setIsLoading(false);
        setError('Could not verify stock for checkout. Please try again.');
        return;
      }

      const issues = Object.values(results).filter(item => item.status !== 'ok');
      if (issues.length === 0) {
        setIsLoading(false);
        await proceed();
        return;
      }

      // Build human-readable issue list
      const issueDetails = issues.map(v => {
        const cartItem = cartState.cartArray.find(
          i => i.selectedSubProductId === v.subProductId && (i.selectedSizeId || null) === (v.sizeId || null)
        );
        return {
          name: cartItem?.name || 'Item',
          status: v.status,
          currentPrice: v.currentPrice,
          oldPrice: v.oldPrice,
          maxQuantity: v.maxQuantity,
          stockStatus: v.stockStatus,
        };
      });

      setCheckoutValidation(results);
      setValidationIssues(issueDetails);
      setIsLoading(false);
      setShowValidationModal(true);
    } catch {
      setIsLoading(false);
      setError('Could not verify stock for checkout. Please try again.');
    }
  };

  const handleAcceptAndContinue = () => {
    setShowValidationModal(false);
    applyValidationUpdates(checkoutValidation);
    if (validationIssues.some(issue => issue.status !== 'price_changed')) {
      router.push('/cart');
      return;
    }
    retryShippingQuote(attempt => attempt + 1);
  };

  // ── Main submit ───────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate())                     return;
    if (cartState.cartArray.length === 0) { setError('Your cart is empty'); return; }
    if (!deliveryFeeResolved) {
      setError('Confirm the delivery quote before placing your order.');
      return;
    }

    // Gift block: invalid details block the submit and focus the first field.
    if (!validateGift()) return;
    // The server 422s a `packagingRequested` gift whose items lack the packaging
    // SKU. A state dispatch here could not be seen by this render's buildItems,
    // so an inconsistent cart blocks with a clear message instead of re-adding.
    if (giftEnabled && gift.packagingRequested && giftPackaging.line && !giftPackaging.inCart) {
      setError('Gift packaging was removed from your cart — untick and re-tick it in the gift section, then try again.');
      return;
    }
    if (giftEnabled && gift.packagingRequested && giftPackaging.quantity > 1) {
      setError('Gift wrapping is limited to one per order. Untick and reselect it to keep one.');
      return;
    }
    if (giftEnabled && gift.packagingRequested && !giftPackaging.line) {
      setError('Gift packaging is not available right now — untick it in the gift section, then try again.');
      return;
    }

    if (activePayment === 'wallet' || activePayment === 'gift_card') {
      await validateBeforeCheckout(async () => {
        if (!storedValuePaymentKey || currentStoredValuePaymentKey.current !== storedValuePaymentKey) {
          setError('Checkout changed. Review your total and payment method before paying.');
          return;
        }
        await (activePayment === 'wallet' ? submitWalletPay : submitGiftCardPay)();
      });
      return;
    }
    if (activePayment === 'card') { await validateBeforeCheckout(initStripe); return; }
    if (activePayment === 'bank_transfer' || activePayment === 'opay') {
      await validateBeforeCheckout(() => initHostedPayment(activePayment === 'opay' ? 'opay' : 'korapay'));
      return;
    }
    await validateBeforeCheckout(submitCOD);
  };

  // ── Loading / empty states ────────────────────────────────────────────────
  if (!mounted || cartStatus !== 'loaded') return (
    <div className="min-h-[60vh] flex items-center justify-center bg-gray-50">
      <div className="w-10 h-10 border-4 border-red-100 border-t-red-700 rounded-full animate-spin" />
    </div>
  );

  // Another storefront market has no payment provider yet (every gateway here is NGN), so
  // an order can never be placed there. The pilot's checkout is retailer-owned and not built.
  if (international) return (
    <div className="bg-gray-50 min-h-screen">
      <div className="container mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-gray-900">{t('checkout.notOpenTitle', { country: market.name })}</h1>
        <p className="mt-3 text-sm text-gray-600">{t('checkout.notOpenBody')}</p>
        <Link href="/cart" className="mt-6 inline-block rounded-xl bg-red-700 px-5 py-2.5 text-sm font-semibold text-white">
          {t('checkout.backToCart')}
        </Link>
      </div>
    </div>
  );

  if (cartState.cartArray.length === 0) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center px-6">
        <Icon.PiShoppingCartBold size={56} className="mx-auto text-gray-200 mb-4" />
        <h1 className="text-xl font-black text-gray-900 mb-2">Your cart is empty</h1>
        <p className="text-gray-500 text-sm mb-6">Add products before checking out.</p>
        <Link href="/shop" className="inline-flex items-center gap-2 bg-gradient-to-br from-red-700 to-red-900 text-white px-6 py-3 rounded-xl font-bold text-sm">
          <Icon.PiStorefrontBold size={16} /> Browse Shop
        </Link>
      </div>
    </div>
  );

  return (
    <>
      {/* Progress bar */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-20">
        <div className="container mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
          <Link href="/cart" className="flex items-center gap-2 text-sm font-semibold text-gray-500 hover:text-red-700 transition-colors">
            <Icon.PiArrowLeftBold size={15} /> Back to Cart
          </Link>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <div className="flex items-center gap-1.5 text-green-600">
              <div className="w-5 h-5 rounded-full bg-green-500 text-white flex items-center justify-center text-[10px] font-black">1</div>
              <span className="hidden sm:inline">Cart</span>
            </div>
            <div className="w-6 h-0.5 bg-green-500" />
            <div className="flex items-center gap-1.5 text-red-700">
              <div className="w-5 h-5 rounded-full bg-red-700 text-white flex items-center justify-center text-[10px] font-black">2</div>
              <span className="hidden sm:inline">{t('checkout.title')}</span>
            </div>
            <div className="w-6 h-0.5 bg-gray-200" />
            <div className="flex items-center gap-1.5 text-gray-400">
              <div className="w-5 h-5 rounded-full bg-gray-200 text-gray-400 flex items-center justify-center text-[10px] font-black">3</div>
              <span className="hidden sm:inline">Confirmation</span>
            </div>
          </div>
          <div className="w-28" />
        </div>
      </div>

      {/* ── Validation Modal ───────────────────────────────────────────── */}
      <AnimatePresence>
        {showValidationModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 z-50 overflow-hidden"
            >
              <div className="bg-gradient-to-r from-gray-900 to-red-950 px-6 py-4 flex items-center gap-3">
                <Icon.PiWarningCircleBold size={20} className="text-amber-400 flex-shrink-0" />
                <h3 className="text-white font-black text-sm">Cart Updated</h3>
              </div>
              <div className="p-6">
                <p className="text-sm text-gray-600 mb-4">
                  Some items in your cart have changed since you added them. Please review before continuing:
                </p>
                <div className="space-y-2.5 max-h-60 overflow-y-auto mb-5">
                  {validationIssues.map((issue, i) => (
                    <div key={i} className={`flex items-start gap-3 p-3 rounded-xl border text-sm ${
                      issue.status === 'out_of_stock' || issue.status === 'unavailable'
                        ? 'bg-red-50 border-red-100'
                        : 'bg-amber-50 border-amber-100'
                    }`}>
                      {(issue.status === 'out_of_stock' || issue.status === 'unavailable')
                        ? <Icon.PiXCircleBold size={18} className="text-red-500 flex-shrink-0 mt-0.5" />
                        : <Icon.PiWarningBold  size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
                      }
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-900 truncate">{issue.name}</p>
                        {(issue.status === 'out_of_stock' || issue.status === 'unavailable') && (
                          <p className="text-xs text-red-600 mt-0.5">{issue.stockStatus === 'checkout_warehouse_unavailable'
                              ? 'This seller’s checkout warehouse is unavailable.'
                              : issue.status === 'out_of_stock'
                                ? 'Out of stock at the checkout warehouse.'
                                : 'This item is unavailable for checkout.'}</p>
                        )}
                        {issue.status === 'price_changed' && issue.currentPrice != null && (
                          <p className="text-xs text-amber-700 mt-0.5">
                            Price changed: {fmt(issue.oldPrice ?? 0)} → <strong>{fmt(issue.currentPrice)}</strong>
                          </p>
                        )}
                        {issue.status === 'quantity_reduced' && issue.maxQuantity != null && (
                          <p className="text-xs text-amber-700 mt-0.5">
                            Only <strong>{issue.maxQuantity}</strong> unit{issue.maxQuantity !== 1 ? 's' : ''} available at the checkout warehouse
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setShowValidationModal(false); router.push('/cart'); }}
                    className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 font-semibold rounded-xl text-sm hover:bg-gray-50 transition-colors"
                  >
                    Back to Cart
                  </button>
                  <button
                    onClick={handleAcceptAndContinue}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-br from-red-700 to-red-900 text-white font-bold rounded-xl text-sm hover:from-red-800 hover:to-red-950 transition-all"
                  >
                    {validationIssues.some(issue => issue.status !== 'price_changed') ? 'Update Cart' : 'Review updated total'}
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="bg-gray-50 min-h-screen">
        <div className="container mx-auto max-w-6xl px-4 py-8">
          <h1 className="sr-only">{t('checkout.title')}</h1>
          {!isAuthenticated && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 bg-white px-5 py-3 text-sm">
              <p className="font-semibold text-gray-800">Checking out as a guest</p>
              <Link className="font-semibold text-red-700 underline" href={`/login?redirect=${encodeURIComponent(giftCheckoutPath(new URLSearchParams(window.location.search)))}`}>
                Sign in
              </Link>
            </div>
          )}
          <div className="mb-5">
            <PlacementBanner placement="checkout" variant="compact" limit={1} />
          </div>
          <form onSubmit={handleSubmit}>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  role="alert"
                  className="mb-5 flex items-center gap-3 bg-red-50 border border-red-200 rounded-2xl px-5 py-3.5"
                >
                  <Icon.PiWarningCircleBold size={18} className="text-red-600 flex-shrink-0" />
                  <div className="text-sm text-red-700 font-medium">
                    <p>{error}</p>
                    {previousPaymentUrl && <Link href={previousPaymentUrl} className="underline">Check previous payment</Link>}
                  </div>
                  <button type="button" onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-600">
                    <Icon.PiXBold size={14} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col lg:flex-row gap-6">

              {/* ── Left: Forms ─────────────────────────────────────────── */}
              <div className="lg:w-3/5 space-y-5">

                {/* Customer info */}
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center gap-2.5 px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-900 to-red-950">
                    <Icon.PiUserBold size={16} className="text-red-400" />
                    <h2 className="text-sm font-black text-white">{giftEnabled ? 'Your contact details' : 'Customer Information'}</h2>
                  </div>
                  <div className="p-5 grid sm:grid-cols-2 gap-4">
                    <Field label="First Name" name="firstName" icon={Icon.PiUserBold} value={form.firstName} error={errors.firstName} onChange={handleChange} onBlur={() => handleBlurField('firstName')} autoComplete="given-name" />
                    <Field label="Last Name" name="lastName" icon={Icon.PiUserBold} value={form.lastName} error={errors.lastName} onChange={handleChange} onBlur={() => handleBlurField('lastName')} autoComplete="family-name" />
                    <Field label="Email Address" name="email" type="email" icon={Icon.PiEnvelopeBold} value={form.email} error={errors.email} onChange={handleChange} onBlur={() => handleBlurField('email')} autoComplete="email" />
                    <Field label="Phone Number" name="phone" type="tel" inputMode="tel" icon={Icon.PiPhoneBold} placeholder="+234" value={form.phone} error={errors.phone} onChange={handleChange} onBlur={() => handleBlurField('phone')} autoComplete="tel" />
                  </div>
                </div>

                {/* Send as a gift? (order-level gift object) */}
                <CheckoutGiftSection
                  enabled={giftEnabled}
                  details={gift}
                  errors={giftErrors}
                  submitTick={giftSubmitTick}
                  packaging={giftPackaging}
                  formatPrice={fmt}
                  onToggle={handleGiftToggle}
                  onChange={patch => setGift(g => ({ ...g, ...patch }))}
                />

                {/* Shipping address */}
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center gap-2.5 px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-900 to-red-950">
                    <Icon.PiTruckBold size={16} className="text-red-400" />
                    <h2 className="text-sm font-black text-white">{giftEnabled ? 'Recipient’s delivery address' : 'Delivery Address'}</h2>
                  </div>
                  <div className="p-5 space-y-4">
                    {/* Saved address picker */}
                    {savedAddresses.length > 0 && !giftEnabled && (
                      <div>
                        <p className="text-xs font-semibold text-gray-600 mb-2 flex items-center gap-1.5">
                          <Icon.PiBookmarkSimpleBold size={12} className="text-red-600" /> Saved Addresses
                        </p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {savedAddresses.map((addr: any) => (
                            <button
                              key={addr._id}
                              type="button"
                              onClick={() => applyAddressToForm(addr)}
                              className={`text-left p-3 rounded-xl border text-xs transition-all ${
                                selectedAddrId === addr._id
                                  ? 'border-red-500 bg-red-50 ring-1 ring-red-400'
                                  : 'border-gray-200 bg-gray-50 hover:border-red-200 hover:bg-red-50/40'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-bold text-gray-800">{addr.label || 'Address'}</span>
                                {addr.isDefaultShipping && (
                                  <span className="text-[9px] font-bold bg-red-700 text-white px-1.5 py-0.5 rounded-full">Default</span>
                                )}
                              </div>
                              <p className="text-gray-600 truncate">{addr.fullName}</p>
                              <p className="text-gray-500 truncate">{addr.addressLine1}</p>
                              <p className="text-gray-500">{addr.city ? `${addr.city}, ` : ''}{addr.state}</p>
                            </button>
                          ))}
                        </div>
                        <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
                          <Icon.PiPencilSimple size={11} /> Or enter a new address below
                        </p>
                      </div>
                    )}

                    <AddressAutocomplete
                      value={form.address}
                      onChange={handleAddressSelect}
                      onBestMatch={handleBestMatch}
                      onClearError={() => {}}
                      onBlur={() => handleBlurField('address')}
                      error={errors.address}
                      id="checkout-address"
                      label="Street Address"
                      placeholder="Estate, street or landmark…"
                    />

                    {/* Location map */}
                    <LocationPickerMap
                      lat={addressDetails?.lat ?? null}
                      lon={addressDetails?.lon ?? null}
                      onLocationChange={handleMapLocationChange}
                    />

                    {/* State + LGA row */}
                    <div className="grid sm:grid-cols-2 gap-4">
                      {/* State */}
                      <div>
                        <label htmlFor="checkout-state" className="text-xs font-semibold text-gray-600 mb-1.5 block">
                          State <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <Icon.PiMapPinBold size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                          <select
                            id="checkout-state"
                            name="state" value={form.state} onChange={handleChange}
                            onBlur={() => handleBlurField('state')}
                            aria-invalid={errors.state ? true : undefined}
                            aria-describedby={errors.state ? 'checkout-state-error' : undefined}
                            className={`${inputCls(errors.state)} pl-10 pr-8 appearance-none`}
                          >
                            <option value="">Select state…</option>
                            {[
                              'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
                              'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT - Abuja','Gombe',
                              'Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos',
                              'Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto',
                              'Taraba','Yobe','Zamfara',
                            ].map(s => <option key={s}>{s}</option>)}
                          </select>
                          <Icon.PiCaretDownBold size={12} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                        </div>
                        {errors.state && <p id="checkout-state-error" role="alert" className="mt-1 text-xs text-red-500 flex items-center gap-1"><Icon.PiWarningCircleBold size={11} />{errors.state}</p>}
                      </div>

                      {/* LGA */}
                      <div>
                        <label htmlFor="checkout-lga" className="text-xs font-semibold text-gray-600 mb-1.5 flex items-center gap-1.5">
                          Local Government Area (LGA) <span className="text-red-500">*</span>
                          {lgaLoading && <span className="w-3 h-3 rounded-full border-2 border-red-200 border-t-red-600 animate-spin" />}
                        </label>
                        <div className="relative">
                          <Icon.PiBuildingsBold size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                          <select
                            id="checkout-lga"
                            name="lga" value={form.lga} onChange={handleChange}
                            onBlur={() => handleBlurField('lga')}
                            disabled={!form.state || lgaLoading}
                            aria-invalid={errors.lga ? true : undefined}
                            aria-describedby={errors.lga ? 'checkout-lga-error' : undefined}
                            className={`${inputCls(errors.lga)} pl-10 pr-8 appearance-none disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            <option value="">
                              {!form.state ? 'Select state first' : lgaLoading ? 'Loading…' : 'Select LGA…'}
                            </option>
                            {lgaList.map(l => <option key={l} value={l}>{l}</option>)}
                          </select>
                          <Icon.PiCaretDownBold size={12} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                        </div>
                        {errors.lga && <p id="checkout-lga-error" role="alert" className="mt-1 text-xs text-red-500 flex items-center gap-1"><Icon.PiWarningCircleBold size={11} />{errors.lga}</p>}
                      </div>
                    </div>

                    {/* Shipping rate preview card */}
                    <AnimatePresence>
                      {form.state && (
                        <motion.div
                          initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                          className={`rounded-xl border px-4 py-3 flex items-center gap-3 text-sm ${
                            shippingQuoteFailed
                              ? 'bg-red-50 border-red-200'
                              : shippingRate?.isFree
                                ? 'bg-green-50 border-green-200'
                                : 'bg-blue-50 border-blue-200'
                          }`}
                        >
                          {!form.lga ? (
                            <span className="text-blue-800">Select your LGA to see the delivery fee and estimated arrival.</span>
                          ) : shippingLoading ? (
                            <>
                              <span className="w-4 h-4 rounded-full border-2 border-blue-200 border-t-blue-600 animate-spin flex-shrink-0" />
                              <span className="text-blue-600 text-xs">Calculating delivery fee…</span>
                            </>
                          ) : shippingQuoteFailed ? (
                            <>
                              <Icon.PiWarningCircleBold size={18} className="text-red-500 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-red-700">Delivery fee could not be calculated</p>
                                <button type="button" className="text-xs font-semibold text-blue-700 underline mt-0.5"
                                  onClick={() => retryShippingQuote(attempt => attempt + 1)}>Try again</button>
                              </div>
                            </>
                          ) : shippingRate && hasCurrentShippingQuote ? (
                            <>
                              <Icon.PiTruckBold size={18} className={shippingRate.isFree ? 'text-green-600 flex-shrink-0' : 'text-blue-600 flex-shrink-0'} />
                              <div className="flex-1 min-w-0">
                                <p className={`font-bold ${shippingRate.isFree ? 'text-green-700' : 'text-blue-800'}`}>
                                  {/* A partly waived fee shows both numbers, so the
                                      discount is visible rather than just a lower price. */}
                                  {perkApplied && !shippingRate.isFree && shippingRate.baseFee ? (
                                    <>
                                      <span className="line-through font-normal text-blue-400 mr-1.5">{fmt(shippingRate.baseFee)}</span>
                                      {fmt(shippingRate.fee)}
                                    </>
                                  ) : (
                                    shippingRate.isFree ? 'Free Delivery' : fmt(shippingRate.fee)
                                  )}
                                </p>
                                {perkLine && (
                                  <p className="text-xs font-semibold text-green-700 mt-0.5 flex items-center gap-1">
                                    <Icon.PiSparkleBold size={12} /> {perkLine}
                                  </p>
                                )}
                                <p className={`text-xs mt-0.5 ${shippingRate.isFree ? 'text-green-600' : 'text-blue-600'}`}>
                                  {shippingRate.isFree && !perkApplied
                                    ? 'Your order qualifies for free delivery!'
                                    : shippingRate.source === 'google' && shippingRate.distanceKm
                                      ? `~${shippingRate.distanceKm} km${shippingRate.routeType === 'multi-vendor' ? ` · ${shippingRate.stops} pickup stops` : ''}`
                                      : `${shippingRate.label}`
                                  }
                                </p>
                                {(isMainSite ? form.state : tenantDeliveryEstimate) && (
                                  <p className="text-xs text-gray-600 mt-0.5">
                                    {isMainSite ? marketplaceDeliveryTiming : tenantDeliveryEstimate}
                                  </p>
                                )}
                                {/* Suppressed once the waiver applies — telling someone
                                    who is already getting free delivery to spend ₦2m more
                                    to get free delivery reads as a bug. */}
                                {!isMainSite && !shippingRate.isFree && !perkApplied && shippingRate.remaining > 0 && (
                                  <p className="text-xs text-blue-500 mt-0.5">
                                    Add {fmt(shippingRate.remaining)} more to get free delivery
                                  </p>
                                )}
                                {/* Doorstep vs park collection, priced by the server's
                                    parcel quote. Pickup is selectable only when the
                                    quote confirms carrier pickup points; otherwise it
                                    shows as an estimate row (never a dead control). */}
                                {isMainSite && shippingRate.source === 'parcel' && (
                                  <DeliveryOptionPicker
                                    options={shippingRate.options}
                                    selected={deliveryOption}
                                    pickupPoint={pickupPoint}
                                    onSelect={(type) => { setDeliveryOption(type); if (type !== 'pickup') setPickupPoint(''); }}
                                    onPickPoint={setPickupPoint}
                                  />
                                )}
                              </div>
                            </>
                          ) : null}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <Field label="Postal Code" name="zipCode" required={false} icon={Icon.PiMapTrifoldBold} value={form.zipCode} onChange={handleChange} inputMode="numeric" autoComplete="postal-code" />
                  </div>
                </div>

                <CheckoutPickupOption />

                {/* Payment method */}
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  <div className="flex items-center gap-2.5 px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-900 to-red-950">
                    <Icon.PiCreditCardBold size={16} className="text-red-400" />
                    <h2 className="text-sm font-black text-white">Payment Method</h2>
                  </div>
                  <div className="p-5">
                    {/* Stripe form */}
                    <AnimatePresence>
                      {showStripeForm && stripeData && (
                        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-4">
                          <div className="flex items-center justify-between mb-3">
                            <p className="text-sm font-bold text-gray-900 flex items-center gap-2">
                              <Icon.PiCreditCardBold size={16} className="text-red-700" /> Enter card details
                            </p>
                            <button
                              type="button"
                              onClick={() => { setShowStripeForm(false); setStripeData(null); }}
                              className="text-xs text-gray-400 hover:text-red-700 flex items-center gap-1"
                            >
                              <Icon.PiArrowLeftBold size={12} /> Change method
                            </button>
                          </div>
                          <PaymentHandler
                            clientSecret={stripeData.clientSecret}
                            amount={total}
                            onPaymentSuccess={handleStripeSuccess}
                            onPaymentError={(msg) => { setError(msg); setShowStripeForm(false); setStripeData(null); }}
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {!showStripeForm && (
                      <div className="space-y-2.5">
                        {PAYMENT_METHODS.filter(({ id }) => canShowPayment(id)).map(({ id, name, description, icon: Ic, badge }) => {
                          const active = activePayment === id;
                          const disabled = !canSelectPayment(id);
                          let details: string = description;
                          if (storedValueUnavailable && (id === 'wallet' || id === 'gift_card')) {
                            details = 'Available for positive whole-naira totals only';
                          } else if (id === 'wallet' && walletBalance === null) {
                            details = 'Wallet balance unavailable';
                          } else if (id === 'wallet' && !deliveryFeeResolved) {
                            details = 'Confirm delivery to check if you can pay with Wallet';
                          }
                          return (
                            <div key={id}>
                              <label
                                className={`flex items-center gap-3.5 focus-within:ring-2 focus-within:ring-red-700 p-3.5 rounded-xl border transition-all ${
                                  disabled
                                    ? 'border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed'
                                    : active
                                      ? 'border-red-200 bg-red-50 cursor-pointer'
                                      : 'border-gray-200 hover:border-red-100 bg-white hover:bg-gray-50 cursor-pointer'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="payment"
                                  checked={active}
                                  disabled={disabled}
                                  onClick={() => { if (active) setSelectedPayment(id); }}
                                  onChange={() => { setSelectedPayment(id); setGiftCardError(''); }}
                                  className="peer sr-only"
                                />
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all ${
                                  active ? 'bg-red-700 text-white' : 'bg-gray-100 text-gray-500'
                                }`}>
                                  <Ic size={19} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className={`font-bold text-sm ${active ? 'text-red-800' : 'text-gray-800'}`}>{name}</p>
                                    {badge && !disabled && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">{badge}</span>
                                    )}
                                    {id === 'wallet' && walletBalance !== null && (
                                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                        walletInsufficient ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-700'
                                      }`}>
                                        {fmt(walletBalance)} available{walletInsufficient ? ' — insufficient' : ''}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-gray-400 mt-0.5">{details}</p>
                                </div>
                                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                                  active ? 'border-red-700 bg-red-700' : 'border-gray-300'
                                }`}>
                                  {active && <Icon.PiCheckBold size={11} className="text-white" />}
                                </div>
                              </label>

                              {/* Gift card code input — shown when gift_card is selected */}
                              {id === 'gift_card' && active && (
                                <div className="mt-2 px-3 pb-3 bg-red-50 rounded-b-xl border border-t-0 border-red-200">
                                  <label htmlFor="gift-card-code" className="text-xs font-semibold text-gray-600 mb-2 pt-2 block">Enter gift card code</label>
                                  <div className="flex gap-2">
                                    <input
                                      id="gift-card-code"
                                      type="text"
                                      autoComplete="off"
                                      value={giftCardCode}
                                      onChange={e => { setGiftCardCode(e.target.value.toUpperCase()); setGiftCardInfo(null); setGiftCardError(''); }}
                                      aria-invalid={giftCardError ? true : undefined}
                                      aria-describedby={giftCardError ? 'gift-card-code-error' : undefined}
                                      placeholder="XXXX-XXXX-XXXX"
                                      className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono bg-white focus:outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100 uppercase"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => checkGiftCard(giftCardCode)}
                                      disabled={giftCardChecking || !giftCardCode.trim()}
                                      className="px-3 py-2 bg-red-700 text-white text-xs font-bold rounded-lg hover:bg-red-800 transition-colors disabled:opacity-50"
                                    >
                                      {giftCardChecking ? '…' : 'Check'}
                                    </button>
                                  </div>
                                  {giftCardError && (
                                    <p id="gift-card-code-error" className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                                      <Icon.PiWarningCircleBold size={11} />{giftCardError}
                                    </p>
                                  )}
                                  {giftCardInfo && (
                                    <div className={`mt-2 flex items-center gap-2 text-xs font-semibold rounded-lg px-3 py-2 ${
                                      giftCardInfo.balance >= total ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                    }`}>
                                      <Icon.PiCheckCircleBold size={13} />
                                      Balance: {fmt(giftCardInfo.balance)}
                                      {giftCardInfo.balance < total && ` — insufficient for ${fmt(total)}`}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ── Right: Order summary ─────────────────────────────────── */}
              <div className="lg:w-2/5">
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden sticky top-20">
                  <div className="px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-900 to-red-950">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <Icon.PiShoppingCartBold size={16} /> {t('checkout.orderSummary')}
                    </h2>
                    <p className="text-xs text-red-300 mt-0.5">{cartState.cartArray.length} item{cartState.cartArray.length !== 1 ? 's' : ''}</p>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Items */}
                    <div className="space-y-3 max-h-52 overflow-y-auto pr-1">
                      {cartState.cartArray.map(item => {
                        const img = item.thumbImage?.[0] || (item as any).primaryImage?.url || (item as any).images?.[0]?.url;
                        return (
                          <div key={item.cartItemId} className="flex items-center gap-3 bg-gray-50 rounded-xl p-2.5">
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-gray-100 flex-shrink-0">
                              {img
                                ? <Image src={img} alt={item.name} width={48} height={48} className="w-full h-full object-contain p-0.5" />
                                : <div className="w-full h-full flex items-center justify-center"><Icon.PiImageBold size={16} className="text-gray-300" /></div>}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-gray-900 truncate">{item.name}</p>
                              <p className="text-xs text-gray-400">Qty: {item.quantity || 1}{visibleSizeLabel(item.selectedSizeLabel, item.selectedSize) ? ` · ${visibleSizeLabel(item.selectedSizeLabel, item.selectedSize)}` : ''}{item.selectedColor ? ` · ${item.selectedColor}` : ''}</p>
                            </div>
                            <span className="text-sm font-black text-gray-900 flex-shrink-0">{fmt(getEffectiveUnitPrice(item) * (item.quantity || 1))}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* The first-order offer applies to Abuja/FCT delivery only. */}
                    {(!form.state || toApiState(form.state) === 'Federal Capital Territory') &&
                      (!isMainSite || !form.state || !form.lga || !isAuthenticated) &&
                      <FirstOrderPerkBanner variant="card" subtotal={subtotal} returnTo="/checkout" />}
                    {isMainSite && form.state && form.lga && vendorKey && !shippingLoading &&
                      cartState.cartArray.every(item => item.selectedVendorId || item.tenantId) &&
                      shippingRate && shippingQuoteKey === quoteKey && (
                        <DeliveryTopUp quote={shippingRate} subtotal={subtotal} sellerKey={vendorKey} />
                      )}

                    {/* Coupon */}
                    <CouponComponent
                      onCouponApplied={(code, disc) => { setCouponDiscount(disc); setAppliedCoupon(code); }}
                      onCouponRemoved={() => { setCouponDiscount(0); setAppliedCoupon(''); }}
                      cartItems={cartState.cartArray}
                      subtotal={subtotal}
                      shipping={shipping}
                    />

                    {/* Totals */}
                    <div className="space-y-2 text-sm border-t border-gray-100 pt-3">
                      <div className="flex justify-between text-gray-600">
                        <span>Subtotal</span><span className="font-semibold">{fmt(subtotal)}</span>
                      </div>
                      {discount > 0 && (
                        <div className="flex justify-between text-green-600">
                          <span>Discount</span><span className="font-semibold">-{fmt(discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-600">
                        <span className="flex items-center gap-1">
                          Delivery
                          {shippingLoading && <span className="w-2.5 h-2.5 rounded-full border-2 border-gray-200 border-t-gray-500 animate-spin" />}
                        </span>
                        <span className={`font-semibold ${shippingRate?.isFree ? 'text-green-600' : ''}`}>
                          {!form.state
                            ? <span className="text-gray-400 text-xs">Select state</span>
                            : !form.lga
                              ? <span className="text-gray-400 text-xs">Select LGA</span>
                              : shippingQuoteFailed
                                ? <span className="text-red-500 text-xs">Retry needed</span>
                                : !deliveryFeeResolved
                                  ? <span className="text-gray-400 text-xs">…</span>
                                  : shipping === 0 ? 'Free' : fmt(shipping)}
                        </span>
                      </div>
                      {shippingRate && hasCurrentShippingQuote && !shippingLoading && (
                        <div className="text-xs text-gray-400 space-y-0.5">
                          {perkLine ? (
                            <p className="text-green-600 flex items-center gap-1 font-semibold">
                              <Icon.PiCheckCircleBold size={12} /> {perkLine}
                            </p>
                          ) : shippingRate.isFree ? (
                            <p className="text-green-600 flex items-center gap-1">
                              <Icon.PiCheckCircleBold size={12} /> Free delivery — order qualifies!
                            </p>
                          ) : (
                            <>
                              {shippingRate.source === 'google' && shippingRate.distanceKm ? (
                                <p className="flex items-center gap-1">
                                  <Icon.PiRoadHorizonBold size={11} />
                                  ~{shippingRate.distanceKm} km by road
                                  {shippingRate.routeType === 'multi-vendor' && ` · ${shippingRate.stops} pickup stops`}
                                </p>
                              ) : (
                                <p className="flex items-center gap-1">
                                  <Icon.PiMapPinBold size={11} /> {shippingZone}
                                </p>
                              )}
                              {tenantDeliveryEstimate && (
                                <p className="flex items-center gap-1">
                                  <Icon.PiCalendarBold size={11} /> {tenantDeliveryEstimate}
                                </p>
                              )}
                              <p className="flex items-center gap-1">
                                <Icon.PiInfoBold size={11} /> Base rate — bulk/carton orders may vary
                              </p>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-between items-center border-t border-gray-100 pt-3">
                      <span className="font-black text-gray-900">Total</span>
                      <span className="text-xl font-black text-gray-900">{fmt(total)}</span>
                    </div>

                    {/* Expected arrival — shown before the customer commits to
                        pay, once the delivery option is resolved. */}
                    {shippingRate && hasCurrentShippingQuote && !shippingLoading && (
                      <div className="rounded-xl border border-gray-100 bg-gray-50 px-3.5 py-2.5 flex items-start gap-1.5 text-xs text-gray-600">
                        <Icon.PiCalendarCheckBold size={13} className="text-gray-400 mt-0.5 flex-shrink-0" />
                        <DeliveryEta
                          daysMin={shippingRate.deliveryDaysMin}
                          daysMax={shippingRate.deliveryDaysMax}
                          fallback={isMainSite ? marketplaceDeliveryTiming : tenantDeliveryEstimate}
                        />
                      </div>
                    )}

                    {/* Submit */}
                    {!showStripeForm && (
                      <>
                        <button
                          type="submit"
                          disabled={isLoading || !deliveryFeeResolved || (activePayment === 'gift_card' && (!giftCardCode.trim() || (giftCardInfo !== null && giftCardInfo.balance < total)))}
                          aria-disabled={isLoading || !deliveryFeeResolved}
                          className="w-full flex items-center justify-center gap-2.5 bg-gradient-to-br from-red-700 to-red-900 text-white py-3.5 rounded-xl font-bold text-sm hover:from-red-800 hover:to-red-950 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
                        >
                          {isLoading ? (
                            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Processing…</>
                          ) : !deliveryFeeResolved ? (
                            <>
                              <Icon.PiTruckBold size={16} />
                              {shippingLoading
                                ? 'Calculating delivery…'
                                : shippingQuoteFailed
                                  ? 'Delivery quote unavailable'
                                  : 'Confirm delivery to continue'}
                            </>
                          ) : (
                            <>
                              <Icon.PiLockKeyBold size={16} />
                              {activePayment === 'wallet' ? `Pay ${fmt(total)} from Wallet` : activePayment === 'gift_card' ? `Pay ${fmt(total)} with Gift Card` : `Pay ${fmt(total)}`}
                            </>
                          )}
                        </button>
                        {!deliveryFeeResolved && !isLoading && (
                          <p className="text-xs text-gray-400 text-center" role="status">
                            {shippingQuoteFailed
                              ? 'We could not confirm the delivery fee for your address — try the quote again above.'
                              : shippingLoading
                                ? 'Finalising your delivery fee — the exact total is confirmed before you pay.'
                                : 'Choose your delivery state and area so the exact total can be confirmed.'}
                          </p>
                        )}
                      </>
                    )}

                    {/* Trust badges */}
                    <CheckoutTrustPolicy />
                    <div className="flex items-center justify-center gap-4 text-xs text-gray-400 pt-1">
                      <span className="flex items-center gap-1"><Icon.PiShieldCheckBold size={13} className="text-green-500" /> Secure</span>
                      <span className="flex items-center gap-1"><Icon.PiLockKeyBold size={13} className="text-blue-500" /> Encrypted</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </form>
        </div>
      </div>
    </>
  );
}
