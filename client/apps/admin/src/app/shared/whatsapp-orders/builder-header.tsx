'use client';
import React from 'react';
import * as Icon from 'react-icons/pi';

export default function BuilderHeader({
  customerStatus,
  busy,
  onSubmit,
  canSubmit,
  quotationActions,
  title = 'New WhatsApp order',
  editing = false,
  business = false,
}: {
  /** 'Registered customer — attaches to their account' | 'Guest order' | 'Checking…' */
  customerStatus: string;
  busy: boolean;
  canSubmit: boolean;
  onSubmit: () => void;
  quotationActions: React.ReactNode;
  title?: string;
  editing?: boolean;
  business?: boolean;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
      <div className="flex items-center gap-3">
        {business
          ? <Icon.PiBuildingsBold size={22} className="text-[#b20202]" />
          : <Icon.PiWhatsappLogoBold size={22} className="text-green-600" />}
        <div>
          <h1 className="text-xl font-semibold text-gray-900">
            {title}
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">{customerStatus}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {quotationActions}
        <button
          type="button"
          onClick={onSubmit}
          disabled={!canSubmit || busy}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold disabled:opacity-50 ${editing
            ? 'border border-gray-200 text-gray-700 hover:bg-gray-50'
            : 'bg-brand text-white hover:bg-brand-dark'}`}
        >
          <Icon.PiCheckBold size={14} /> {busy ? 'Creating…' : 'Create order'}
        </button>
      </div>
    </div>
  );
}
