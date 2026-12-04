'use client';

import { PiCheck } from 'react-icons/pi';
import type { RequestTab } from './request-tabs';

const steps = [
  { label: 'Review', tab: 'products', statuses: ['submitted', 'under_review'] },
  { label: 'Sourcing', tab: 'sourcing', statuses: ['sourcing_in_progress', 'awaiting_supplier_quotations', 'quotation_being_prepared'] },
  { label: 'Quotation', tab: 'quotations', statuses: ['quotation_sent', 'customer_reviewing', 'revision_requested', 'quotation_rejected', 'quotation_accepted'] },
  { label: 'Payment', tab: 'quotations', statuses: ['awaiting_payment', 'partially_paid', 'payment_confirmed'] },
  { label: 'Fulfilment', tab: 'history', statuses: ['procurement_in_progress', 'ready_for_dispatch', 'out_for_delivery', 'partially_delivered', 'delivered', 'completed'] },
] as const;

export function defaultRequestTab(status: string): RequestTab {
  if (status === 'cancelled' || status === 'expired') return 'history';
  return steps.find(step => step.statuses.includes(status))?.tab ?? 'products';
}

export default function RequestStepper({ status, sourced, total, onSelect }: {
  status: string;
  sourced?: number;
  total?: number;
  onSelect: (tab: RequestTab) => void;
}) {
  const current = steps.findIndex(step => step.statuses.includes(status));
  return <nav aria-label="Request progress" className="mb-5 overflow-x-auto">
    <ol className="flex min-w-max items-center gap-1.5">
      {steps.map((step, index) => {
        const done = current >= 0 && index < current;
        const active = index === current;
        const caption = step.label === 'Sourcing' && total ? `Sourcing · ${sourced ?? 0}/${total}` : step.label;
        return <li key={step.label}>
          <button type="button" disabled={active} onClick={() => onSelect(step.tab)} aria-current={active ? 'step' : undefined}
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${
              active ? 'bg-brand font-semibold text-white'
                : done ? 'bg-gray-100 text-gray-600 dark:bg-gray-50'
                  : 'border border-gray-200 text-gray-600 dark:border-gray-800'}`}>
            {done && <PiCheck className="size-3.5" aria-hidden />}
            {caption}
          </button>
        </li>;
      })}
    </ol>
  </nav>;
}
