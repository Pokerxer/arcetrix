'use client';

import React from 'react';
import * as Icon from 'react-icons/pi';
import type { FormData } from './ApplyForm';
import type { SignupMarket } from '../market';
import { Field, StepHeader, InfoNote, inputCls } from './step-ui';

// Address search and map are Nigeria-only today (the places lookup is restricted to NG),
// so international applicants type their address; coordinates are optional server-side.
export function InternationalAddressStep({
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
    <div className="space-y-5">
      <StepHeader
        title="Where is your business?"
        subtitle={`Your registered trading address in ${market.name}. We use it for verification and, later, for delivery coverage.`}
      />

      <Field label="Street address" required error={errors.street}>
        <input
          type="text"
          autoFocus
          autoComplete="address-line1"
          maxLength={120}
          value={form.street || ''}
          onChange={(e) => update('street', e.target.value)}
          placeholder="Building and street"
          className={inputCls}
        />
      </Field>

      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Town or city" required error={errors.city}>
          <input
            type="text"
            autoComplete="address-level2"
            maxLength={80}
            value={form.city || ''}
            onChange={(e) => update('city', e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label="Postcode" required={market.postcode.required} error={errors.postcode}>
          <input
            type="text"
            autoComplete="postal-code"
            maxLength={10}
            value={form.postcode || ''}
            onChange={(e) => update('postcode', e.target.value)}
            className={inputCls}
          />
        </Field>
      </div>

      {market.subdivisionLabel && (
        <Field label={market.subdivisionLabel} hint="optional" error={errors.state}>
          <input
            type="text"
            autoComplete="address-level1"
            maxLength={60}
            value={form.state || ''}
            onChange={(e) => update('state', e.target.value)}
            className={inputCls}
          />
        </Field>
      )}

      <InfoNote icon={Icon.PiInfoBold} color="blue">
        Applications from {market.name} are reviewed by hand. Prices and billing are confirmed in {market.currency} before you are charged.
      </InfoNote>
    </div>
  );
}
