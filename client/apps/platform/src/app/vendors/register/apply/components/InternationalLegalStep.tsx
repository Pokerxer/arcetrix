'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import type { FormData } from './ApplyForm';
import { INTERNATIONAL_ID_TYPES, type SignupMarket } from '../market';
import { Section, Field, Checkbox, inputCls } from './legal-ui';

export function InternationalLegalStep({
  form,
  update,
  errors,
  market,
}: {
  form: FormData;
  update: <K extends keyof FormData>(key: K, value: FormData[K]) => void;
  errors: Partial<Record<keyof FormData, string>>;
  market: SignupMarket;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-black text-gray-900 mb-1">Legal & verification</h2>
        <p className="text-sm text-gray-500 mb-6">
          We check these by hand before approving your account. Your data is encrypted and never shared.
        </p>
      </div>

      <Section title="Business registration" icon={Icon.PiBuildingBold}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Company registration number" required error={errors.companyNumber} hint={`as registered in ${market.name}`}>
            <input
              type="text"
              maxLength={30}
              value={form.companyNumber || ''}
              onChange={(e) => update('companyNumber', e.target.value.toUpperCase())}
              className={inputCls}
            />
          </Field>
          <Field label="VAT number" error={errors.vatNumber} hint="optional">
            <input
              type="text"
              maxLength={20}
              value={form.vatNumber || ''}
              onChange={(e) => update('vatNumber', e.target.value.toUpperCase())}
              className={inputCls}
            />
          </Field>
        </div>
      </Section>

      <Section title="Director / owner verification" icon={Icon.PiIdentificationCardBold}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="ID type" required error={errors.idType}>
            <select value={form.idType || ''} onChange={(e) => update('idType', e.target.value)} className={inputCls}>
              <option value="" disabled>Select ID type</option>
              {INTERNATIONAL_ID_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="ID number" required error={errors.idNumber} hint="letters, numbers, hyphens">
            <input
              type="text"
              maxLength={30}
              value={form.idNumber || ''}
              onChange={(e) => update('idNumber', e.target.value.replace(/[^A-Za-z0-9-]/g, ''))}
              className={inputCls}
            />
          </Field>
        </div>
      </Section>

      <Section title="Business bank account" icon={Icon.PiCreditCardBold}>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Bank name" required error={errors.bankName}>
            <input
              type="text"
              maxLength={80}
              value={form.bankName || ''}
              onChange={(e) => update('bankName', e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="IBAN or account number" required error={errors.bankAccountNumber}>
            <input
              type="text"
              maxLength={42}
              value={form.bankAccountNumber || ''}
              onChange={(e) => update('bankAccountNumber', e.target.value.toUpperCase())}
              className={inputCls}
            />
          </Field>
        </div>
        <Field label="Account name" required error={errors.bankAccountName} hint="as shown on bank statement">
          <input
            type="text"
            maxLength={100}
            value={form.bankAccountName || ''}
            onChange={(e) => update('bankAccountName', e.target.value)}
            className={inputCls}
          />
        </Field>
      </Section>

      <Section title="Agreements" icon={Icon.PiScrollBold}>
        <div className="space-y-3">
          <Checkbox
            checked={form.ageConfirmed}
            onChange={(v) => update('ageConfirmed', v)}
            error={errors.ageConfirmed}
            label={<>I confirm that the business owner/director is an <strong>adult</strong> and that the business is authorised to trade in {market.name}, including any licence needed to sell alcohol there.</>}
          />
          <Checkbox
            checked={form.termsAccepted}
            onChange={(v) => update('termsAccepted', v)}
            error={errors.termsAccepted}
            label={<>I agree to the <a href="/terms" target="_blank" className="text-red-700 underline hover:text-red-800">Terms of Service</a>, <a href="/vendors/agreement" target="_blank" className="text-red-700 underline hover:text-red-800">Vendor Agreement</a>, and <a href="/privacy-policy" target="_blank" className="text-red-700 underline hover:text-red-800">Privacy Policy</a>.</>}
          />
          <Checkbox
            checked={form.dataConsent}
            onChange={(v) => update('dataConsent', v)}
            error={errors.dataConsent}
            label={<>I consent to DrinksHarbour processing my business and personal data for verification, compliance, and platform operations under applicable data-protection law.</>}
          />
        </div>
      </Section>
    </div>
  );
}
