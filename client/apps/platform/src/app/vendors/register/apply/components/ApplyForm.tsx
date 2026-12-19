'use client';

import React, { useEffect, useState } from 'react';
import * as Icon from 'react-icons/pi';
import { StepsProgress } from './StepsProgress';
import { BusinessStep } from './BusinessStep';
import { AddressStep } from './AddressStep';
import { ContactStep } from './ContactStep';
import { LegalStep } from './LegalStep';
import { PlanStep } from './PlanStep';
import { ReviewStep } from './ReviewStep';
import { SuccessScreen } from './SuccessScreen';
import { MarketPicker } from './MarketPicker';
import { InternationalAddressStep } from './InternationalAddressStep';
import { InternationalLegalStep } from './InternationalLegalStep';
import { activeMarket, buildPayload, mapServerErrors, parseMarkets, validateStep, type SignupMarket } from '../market';

export interface FormData {
  businessName: string;
  slug: string;
  businessType: string;
  description: string;
  addressFormatted: string;
  addressLat: number | null;
  addressLon: number | null;
  city: string;
  state: string;
  postcode: string;
  contactName: string;
  contactRole: string;
  email: string;
  phone: string;
  // Legal & verification
  cacNumber: string;
  cacDoc: string;
  tin: string;
  bvn: string;
  idType: string;
  idNumber: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  nafdacRequired: boolean | null;
  nafdacNumber: string;
  ageConfirmed: boolean;
  termsAccepted: boolean;
  dataConsent: boolean;
  plan: string;
  // International market applications (flag-gated server route). 'NG' = original form.
  market: string;
  street: string;
  companyNumber: string;
  vatNumber: string;
}

const INITIAL: FormData = {
  businessName: '',
  slug: '',
  businessType: '',
  description: '',
  addressFormatted: '',
  addressLat: null,
  addressLon: null,
  city: '',
  state: '',
  postcode: '',
  contactName: '',
  contactRole: '',
  email: '',
  phone: '',
  cacNumber: '',
  cacDoc: '',
  tin: '',
  bvn: '',
  idType: '',
  idNumber: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountName: '',
  nafdacRequired: null,
  nafdacNumber: '',
  ageConfirmed: false,
  termsAccepted: false,
  dataConsent: false,
  plan: 'free_trial',
  market: 'NG',
  street: '',
  companyNumber: '',
  vatNumber: '',
};

const TOTAL_STEPS = 6;

export function ApplyForm() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormData>(INITIAL);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState(false);
  // Markets open for signup. Nigeria-only (no picker) unless the server says otherwise.
  const [markets, setMarkets] = useState<SignupMarket[]>([]);
  const market = activeMarket(markets, form.market);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tenants/apply/markets')
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => { if (!cancelled) setMarkets(parseMarkets(body)); })
      .catch(() => { /* keep the Nigeria-only form */ });
    return () => { cancelled = true; };
  }, []);

  function chooseMarket(id: string) {
    if (id === form.market) return;
    // Address and legal fields differ per country: start them fresh, keep business + contact.
    setForm((prev) => ({
      ...INITIAL,
      businessName: prev.businessName, slug: prev.slug, businessType: prev.businessType, description: prev.description,
      contactName: prev.contactName, contactRole: prev.contactRole, email: prev.email, plan: prev.plan,
      market: id,
    }));
    setErrors({});
  }

  function update<K extends keyof FormData>(key: K, value: FormData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function goToStep(target: number) {
    setStep(target);
    setErrors({});
    setSubmitError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function next() {
    const stepErrors = validateStep(step, form, market);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    if (step < TOTAL_STEPS - 1) {
      goToStep(step + 1);
    } else {
      handleSubmit();
    }
  }

  function back() {
    if (step > 0) goToStep(step - 1);
  }

  async function handleSubmit() {
    setSubmitting(true);
    setSubmitError('');
    try {
      const res = await fetch('/api/tenants/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(form, market)),
      });
      const data = await res.json();
      if (!res.ok) {
        const mapped = mapServerErrors(data);
        if (mapped.step !== null) {
          goToStep(mapped.step);
          setErrors(mapped.errors);
        }
        throw new Error(data?.message || 'Something went wrong. Please try again.');
      }
      setSuccess(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return <SuccessScreen slug={form.slug} />;
  }

  const isLast = step === TOTAL_STEPS - 1;

  return (
    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-10">
      <StepsProgress current={step} total={TOTAL_STEPS} />

      <style dangerouslySetInnerHTML={{
        __html: `@keyframes stepSlide{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:translateX(0)}}`
      }} />

      {/* Step content */}
      <div key={step} style={{ animation: 'stepSlide 0.35s ease-out' }}>
        {step === 0 && markets.length > 1 && (
          <MarketPicker markets={markets} value={form.market} onChange={chooseMarket} />
        )}
        {step === 0 && <BusinessStep form={form} update={update} errors={errors} />}
        {step === 1 && (market
          ? <InternationalAddressStep form={form} update={update} errors={errors} market={market} />
          : <AddressStep form={form} update={update} errors={errors} />)}
        {step === 2 && <ContactStep form={form} update={update} errors={errors}
          phonePlaceholder={market ? `${market.callingCode} …` : undefined} />}
        {step === 3 && (market
          ? <InternationalLegalStep form={form} update={update} errors={errors} market={market} />
          : <LegalStep form={form} update={update} errors={errors} />)}
        {step === 4 && <PlanStep form={form} update={update} errors={errors} market={market} />}
        {step === 5 && <ReviewStep form={form} goToStep={goToStep} market={market} />}
      </div>

      {/* Submit error */}
      {submitError && (
        <div className="mt-5 flex items-center gap-2 bg-red-50 text-red-700 rounded-xl px-4 py-3 text-sm">
          <Icon.PiWarningCircle size={16} className="flex-shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Navigation */}
      <div className="flex items-center justify-between gap-3 mt-8 pt-6 border-t border-gray-50">
        <button
          type="button"
          onClick={back}
          disabled={step === 0}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 disabled:opacity-0 disabled:cursor-default transition-all"
        >
          <Icon.PiArrowLeft size={16} /> Back
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400 font-medium">
            Step {step + 1} of {TOTAL_STEPS}
          </span>
          <button
            type="button"
            onClick={next}
            disabled={submitting}
            className="inline-flex items-center gap-2 bg-gradient-to-br from-red-600 to-red-800 text-white px-6 py-3 rounded-xl font-bold text-sm hover:from-red-700 hover:to-red-900 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 active:scale-95"
          >
            {submitting ? (
              <>
                <Icon.PiSpinnerGap size={16} className="animate-spin" /> Submitting...
              </>
            ) : isLast ? (
              <>
                <Icon.PiPaperPlaneTilt size={16} /> Submit Application
              </>
            ) : (
              <>
                Continue <Icon.PiArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
