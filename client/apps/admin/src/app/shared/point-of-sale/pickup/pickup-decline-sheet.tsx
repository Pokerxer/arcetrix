'use client';

// P2 decline reasons. "Other" needs a typed note. Nothing is charged.

import { useState } from 'react';
import { PrimaryButton, SecondaryButton, focusRing } from './pickup-ui';
import type { DeclineReason } from './types';

const REASONS: { value: DeclineReason; label: string }[] = [
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'damaged_stock', label: 'Damaged stock' },
  { value: 'price_differs', label: 'Price differs on shelf' },
  { value: 'shop_closing', label: 'Shop closing' },
  { value: 'other', label: 'Other — type reason' },
];

export function PickupDeclineSheet({
  number,
  busy,
  disabled,
  onCancel,
  onDecline,
}: {
  number: string;
  busy: boolean;
  disabled: boolean;
  onCancel: () => void;
  onDecline: (reason: DeclineReason, note?: string) => void;
}) {
  const [reason, setReason] = useState<DeclineReason | null>(null);
  const [note, setNote] = useState('');
  const noteNeeded = reason === 'other';
  const ready = !!reason && (!noteNeeded || note.trim().length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pickup-decline-title"
      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-lg"
    >
      <h2 id="pickup-decline-title" className="text-lg font-bold">
        Why can&apos;t you fulfil {number}?
      </h2>
      <fieldset className="mt-3">
        <legend className="sr-only">Decline reason</legend>
        <div className="flex flex-wrap gap-2">
          {REASONS.map((r) => (
            <label
              key={r.value}
              className={`flex min-h-14 cursor-pointer items-center rounded-full border px-4 text-base has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-[#b20202]/30 ${reason === r.value ? 'border-[#b20202] bg-[#b20202]/10 text-[#b20202]' : 'border-gray-300'}`}
            >
              <input
                type="radio"
                name="pickup-decline"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="sr-only"
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      {noteNeeded && (
        <div className="mt-3">
          <label htmlFor="pickup-decline-note" className="text-sm font-medium">
            Reason (the customer sees this)
          </label>
          <textarea
            id="pickup-decline-note"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className={`mt-1 w-full rounded-xl border border-gray-300 p-3 text-base ${focusRing}`}
          />
        </div>
      )}
      <p className="mt-3 text-sm text-gray-600">
        The customer is told the reason. Nothing is charged.
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-3">
        <SecondaryButton onClick={onCancel}>Back</SecondaryButton>
        <PrimaryButton
          onClick={() => reason && onDecline(reason, note.trim() || undefined)}
          busy={busy}
          disabled={disabled || !ready}
        >
          Decline order
        </PrimaryButton>
      </div>
    </div>
  );
}
