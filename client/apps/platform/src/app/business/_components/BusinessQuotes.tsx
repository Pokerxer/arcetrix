'use client';

import { useSearchParams } from 'next/navigation';
import { BusinessSelect, Notice, panel, quietButton } from './BusinessUI';
import { requestPath } from './business-api';
import { businessLabel, type Organization } from './business-types';
import { useBusinessData } from './useBusinessData';
import type { BusinessQuote } from './business-quote-types';
import QuoteActions from './QuoteActions';
import { useState } from 'react';

export default function BusinessQuotes({ organization, requestId, onRefresh }: { organization: Organization; requestId: string; onRefresh: () => void }) {
  const query = useSearchParams();
  const path = `${requestPath(organization._id, requestId)}/quotes`;
  const quotes = useBusinessData<BusinessQuote[]>(path);
  const [selected, setSelected] = useState<string | null>(null);
  const id = selected || query.get('quote');
  const active = quotes.data?.find(quote => quote._id === id) || quotes.data?.[0];
  const returnReference = query.get('quote') === active?._id ? query.get('reference') : null;

  return <section id="business-quotations" className={`${panel} space-y-4 scroll-mt-24`}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h2 className="text-lg font-semibold">Quotations</h2>
      {active && (quotes.data?.length ?? 0) > 1 && <div className="w-full sm:max-w-64">
        <BusinessSelect label="Quotation version" value={active._id} onChange={event => setSelected(event.target.value)}>
          {quotes.data?.map(quote => <option key={quote._id} value={quote._id}>Version {quote.version} · {businessLabel(quote.status)}</option>)}
        </BusinessSelect>
      </div>}
    </div>
    {quotes.loading && <div role="status" className="space-y-2">
      <span className="sr-only">Loading quotations…</span>
      <div aria-hidden className="h-12 animate-pulse rounded-lg bg-zinc-100 motion-reduce:animate-none" />
    </div>}
    {quotes.error && <div className="space-y-3"><Notice error message={quotes.error} /><button type="button" className={quietButton} onClick={quotes.reload}>Retry</button></div>}
    {quotes.data?.length === 0 && <p className="text-sm text-[#4b534b]">Quotations will appear here after DrinksHarbour reviews your request.</p>}
    {active && <QuoteActions key={active._id} initial={active} path={`${path}/${active._id}`} role={organization.membershipRole || ''} approved={organization.status === 'approved'} returnReference={returnReference} onRefresh={onRefresh} />}
  </section>;
}
