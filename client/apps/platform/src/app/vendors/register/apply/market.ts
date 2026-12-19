// Signup market rules for the vendor application form.
//
// Nigeria (market === null) keeps the original rules and payload exactly. Any other
// market is the flag-gated international path served by
// server/validators/internationalTenantApply.js — keep the two in step.
import type { FormData } from './components/ApplyForm';

export interface SignupMarket {
  id: string;
  name: string;
  country: string;
  currency: string;
  defaultLocale: string;
  callingCode: string;
  postcode: { required: boolean; pattern: string };
  subdivisionLabel: string | null;
}

export type FieldErrors = Partial<Record<keyof FormData, string>>;

export const INTERNATIONAL_ID_TYPES = ['International Passport', 'National ID card', 'Driving licence'] as const;

/** Fields only the international payload carries; stripped from Nigerian submissions. */
const INTERNATIONAL_ONLY: (keyof FormData)[] = ['market', 'street', 'companyNumber', 'vatNumber'];
/** Nigeria-only fields; never sent for an international market. */
const NIGERIA_ONLY: (keyof FormData)[] = ['cacNumber', 'cacDoc', 'tin', 'bvn', 'nafdacRequired', 'nafdacNumber', 'description'];

/** The market the form is in, or null for Nigeria (legacy path). */
export function activeMarket(markets: SignupMarket[], id: string): SignupMarket | null {
  if (!id || id === 'NG') return null;
  return markets.find((m) => m.id === id) ?? null;
}

/** Parse GET /api/tenants/apply/markets; anything unexpected means "Nigeria only". */
export function parseMarkets(body: unknown): SignupMarket[] {
  const list = (body as { data?: { markets?: unknown } })?.data?.markets;
  if (!Array.isArray(list)) return [];
  return list.filter((m): m is SignupMarket =>
    !!m && typeof m.id === 'string' && typeof m.name === 'string' && typeof m.callingCode === 'string'
    && typeof m.currency === 'string' && !!m.postcode && typeof m.postcode.pattern === 'string');
}

export function composeAddress(form: Pick<FormData, 'street' | 'city' | 'state' | 'postcode'>, market: SignupMarket): string {
  return [form.street, form.city, form.state, form.postcode, new Intl.DisplayNames(['en'], { type: 'region' }).of(market.country)]
    .map((p) => (p || '').trim()).filter(Boolean).join(', ');
}

export function normalizePhone(v: string): string {
  return v.replace(/[\s()-]/g, '');
}

export function validateStep(step: number, form: FormData, market: SignupMarket | null): FieldErrors {
  return market ? validateInternational(step, form, market) : validateNigeria(step, form);
}

// ─── Nigeria: moved verbatim from ApplyForm.tsx — do not change without the server route ──

function validateNigeria(step: number, form: FormData): FieldErrors {
  const e: FieldErrors = {};

  if (step === 0) {
    if (!form.businessName.trim()) e.businessName = 'Business name is required';
    if (!form.slug.trim()) e.slug = 'Store URL is required';
    if (!form.businessType) e.businessType = 'Please select a business type';
  }

  if (step === 1) {
    if (!form.addressFormatted.trim()) e.addressFormatted = 'Please search and select your business address';
    else if (!form.addressLat || !form.addressLon) e.addressFormatted = 'Please pin your location on the map';
  }

  if (step === 2) {
    if (!form.contactName.trim()) e.contactName = 'Full name is required';
    else if (form.contactName.trim().length < 2) e.contactName = 'Name must be at least 2 characters';
    if (!form.contactRole) e.contactRole = 'Please select your role';
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Enter a valid email address';
    if (!form.phone.trim()) e.phone = 'Phone number is required';
    else if (!/^(\+?234|0)[7-9][01]\d{8}$/.test(form.phone.replace(/\s/g, ''))) e.phone = 'Enter a valid Nigerian phone number (e.g. +234 801 234 5678)';
  }

  if (step === 3) {
    // Business registration
    if (!form.cacNumber.trim()) e.cacNumber = 'CAC registration number is required';
    else if (!/^(RC|BN|IT)\d{5,8}$/i.test(form.cacNumber)) e.cacNumber = 'Format: RC1234567 or BN1234567';
    if (!form.tin.trim()) e.tin = 'Tax ID (TIN) is required';
    else if (!/^\d{10}[-\d]*$/.test(form.tin)) e.tin = 'TIN must be 10-14 digits (hyphens allowed)';
    if (!form.cacDoc) e.cacDoc = 'Please upload your CAC certificate';

    // KYC
    if (!form.bvn.trim()) e.bvn = 'BVN is required';
    else if (!/^\d{11}$/.test(form.bvn)) e.bvn = 'BVN must be exactly 11 digits';
    if (!form.idType) e.idType = 'Please select an ID type';
    if (!form.idNumber.trim()) e.idNumber = 'ID number is required';
    else if (form.idNumber.length < 5) e.idNumber = 'ID number must be at least 5 characters';
    else if (!/^[A-Za-z0-9-]+$/.test(form.idNumber)) e.idNumber = 'ID number can only contain letters, numbers, and hyphens';

    // Bank
    if (!form.bankName) e.bankName = 'Please select your bank';
    if (!form.bankAccountNumber.trim()) e.bankAccountNumber = 'Account number is required';
    else if (!/^\d{10}$/.test(form.bankAccountNumber)) e.bankAccountNumber = 'Account number must be exactly 10 digits';
    if (!form.bankAccountName.trim()) e.bankAccountName = 'Account name is required';
    else if (form.bankAccountName.trim().length < 3) e.bankAccountName = 'Account name must be at least 3 characters';

    // NAFDAC
    if (form.nafdacRequired && !form.nafdacNumber.trim()) e.nafdacNumber = 'NAFDAC number is required for regulated beverages';
    else if (form.nafdacNumber && !/^[A-Za-z0-9\-\/]+$/.test(form.nafdacNumber)) e.nafdacNumber = 'NAFDAC number can only contain letters, numbers, hyphens, and slashes';

    // Agreements
    if (!form.ageConfirmed) e.ageConfirmed = 'You must confirm the owner is 21 or older';
    if (!form.termsAccepted) e.termsAccepted = 'You must accept the Terms and Vendor Agreement';
    if (!form.dataConsent) e.dataConsent = 'You must consent to data processing';
  }

  if (step === 4) {
    if (!form.plan) e.plan = 'Please select a plan';
  }

  return e;
}

// ─── International: mirrors the server's enforced rules ─────────────────────────

function validateInternational(step: number, form: FormData, market: SignupMarket): FieldErrors {
  const e: FieldErrors = {};

  if (step === 0) {
    if (!form.businessName.trim()) e.businessName = 'Business name is required';
    if (!form.slug.trim()) e.slug = 'Store URL is required';
    if (!form.businessType) e.businessType = 'Please select a business type';
  }

  if (step === 1) {
    if (!form.street.trim()) e.street = 'Street address is required';
    if (!form.city.trim()) e.city = 'Town or city is required';
    const pc = form.postcode.trim();
    if (!pc && market.postcode.required) e.postcode = 'Postcode is required';
    else if (pc && !new RegExp(market.postcode.pattern).test(market.country === 'GB' ? pc.toUpperCase() : pc))
      e.postcode = `Enter a valid ${market.name} postcode`;
  }

  if (step === 2) {
    if (!form.contactName.trim()) e.contactName = 'Full name is required';
    else if (form.contactName.trim().length < 2) e.contactName = 'Name must be at least 2 characters';
    if (!form.contactRole) e.contactRole = 'Please select your role';
    if (!form.email.trim()) e.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Enter a valid email address';
    const phone = normalizePhone(form.phone);
    if (!phone) e.phone = 'Phone number is required';
    else if (!/^\+\d{7,15}$/.test(phone) || !phone.startsWith(market.callingCode))
      e.phone = `Enter your number in international format, starting ${market.callingCode}`;
  }

  if (step === 3) {
    if (!form.companyNumber.trim()) e.companyNumber = 'Company registration number is required';
    else if (!/^[A-Za-z0-9 -]{2,30}$/.test(form.companyNumber.trim())) e.companyNumber = 'Letters, numbers, spaces and hyphens only';
    if (form.vatNumber.trim() && !/^[A-Za-z0-9 -]{4,20}$/.test(form.vatNumber.trim())) e.vatNumber = 'Letters, numbers, spaces and hyphens only';
    if (!form.idType) e.idType = 'Please select an ID type';
    if (!form.idNumber.trim()) e.idNumber = 'ID number is required';
    else if (!/^[A-Za-z0-9-]{5,30}$/.test(form.idNumber.trim())) e.idNumber = 'ID number must be 5-30 letters, numbers or hyphens';
    if (!form.bankName.trim()) e.bankName = 'Bank name is required';
    const account = form.bankAccountNumber.replace(/\s/g, '');
    if (!account) e.bankAccountNumber = 'IBAN or account number is required';
    else if (!/^[A-Za-z0-9-]{6,34}$/.test(account)) e.bankAccountNumber = 'Enter an IBAN or account number (6-34 characters)';
    if (!form.bankAccountName.trim()) e.bankAccountName = 'Account name is required';
    else if (form.bankAccountName.trim().length < 3) e.bankAccountName = 'Account name must be at least 3 characters';
    if (!form.ageConfirmed) e.ageConfirmed = 'You must confirm the owner is an adult authorised to trade';
    if (!form.termsAccepted) e.termsAccepted = 'You must accept the Terms and Vendor Agreement';
    if (!form.dataConsent) e.dataConsent = 'You must consent to data processing';
  }

  if (step === 4) {
    if (!form.plan) e.plan = 'Please select a plan';
  }

  return e;
}

/** Nigeria: the original body minus the new international-only keys. International: only what its route reads. */
export function buildPayload(form: FormData, market: SignupMarket | null): Record<string, unknown> {
  const body: Record<string, unknown> = { ...form };
  if (!market) {
    for (const k of INTERNATIONAL_ONLY) delete body[k];
    return body;
  }
  for (const k of NIGERIA_ONLY) delete body[k];
  return {
    ...body,
    market: market.id,
    addressFormatted: composeAddress(form, market),
    addressLat: form.addressLat ?? undefined,
    addressLon: form.addressLon ?? undefined,
    phone: normalizePhone(form.phone),
    bankAccountNumber: form.bankAccountNumber.replace(/\s/g, '').toUpperCase(),
    vatNumber: form.vatNumber.trim() || undefined,
  };
}

const STEP_OF: Partial<Record<keyof FormData, number>> = {
  businessName: 0, slug: 0, businessType: 0,
  addressFormatted: 1, street: 1, city: 1, state: 1, postcode: 1,
  contactName: 2, contactRole: 2, email: 2, phone: 2,
  companyNumber: 3, vatNumber: 3, idType: 3, idNumber: 3, bankName: 3, bankAccountNumber: 3, bankAccountName: 3,
  ageConfirmed: 3, termsAccepted: 3, dataConsent: 3,
  plan: 4,
};

const SERVER_CODES: Record<string, string> = {
  PHONE_NOT_IN_MARKET: 'Enter your number in international format with the country code',
};

/**
 * Server 400 {errors:{field: msg}} → field errors plus the earliest step that has one,
 * so the form can jump the applicant back to the field to fix.
 */
export function mapServerErrors(body: unknown): { errors: FieldErrors; step: number | null } {
  const raw = (body as { errors?: Record<string, unknown> })?.errors;
  if (!raw || typeof raw !== 'object') return { errors: {}, step: null };
  const errors: FieldErrors = {};
  let step: number | null = null;
  for (const [field, msg] of Object.entries(raw)) {
    if (!(field in STEP_OF)) continue;
    const key = field as keyof FormData;
    const text = String(msg ?? '');
    errors[key] = SERVER_CODES[text] || (/ADDRESS_POSTCODE_INVALID/.test(text) ? 'Enter a valid postcode'
      : /ADDRESS_FIELD_REQUIRED/.test(text) ? 'This field is required'
      : text === 'Invalid value' ? 'Please check this field' : text);
    const s = STEP_OF[key]!;
    step = step === null ? s : Math.min(step, s);
  }
  return { errors, step };
}
