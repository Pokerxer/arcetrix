'use client';

import { useSession } from 'next-auth/react';
import { useBusinessAction } from './business-api';
import { openBusinessQuotation } from './business-quote-document';
import type { Quote } from './quote-types';
import { isProductItem, type ProcurementRequest } from './records';
import type { SourcingLine } from './sourcing-types';
import { Feedback, Field, inputClass, money, nameCase, panel, primary } from './ui';
import { getCurrencySymbol } from '@/lib/currency';

const usableStages = [
  'submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations',
  'quotation_being_prepared', 'quotation_sent', 'customer_reviewing', 'revision_requested', 'quotation_rejected',
];
const quoteAmounts = [['shippingFee', `Delivery fee (${getCurrencySymbol()}) — blank uses the calculated zone rate`], ['packagingFee', `Packaging fee (${getCurrencySymbol()})`], ['depositAmount', `Approved deposit (${getCurrencySymbol()})`]] as const;

export default function QuoteComposer({ request, sourceLines, call, onSaved }: {
  request: ProcurementRequest;
  sourceLines?: SourcingLine[];
  call: <T>(path: string, method?: string, body?: unknown) => Promise<{ data: T }>;
  onSaved: () => void;
}) {
  const action = useBusinessAction();
  const { data: session } = useSession();
  if (!usableStages.includes(request.status) || !sourceLines) return null;

  const ready = sourceLines.filter(({ sourcing }) =>
    sourcing?.pricing?.allocatedQuantity && ['available', 'partial'].includes(sourcing.status));
  const productCount = request.items.filter(isProductItem).length;
  const full = ready.length === productCount && ready.every((entry) =>
    entry.requested.quantity === entry.sourcing?.pricing?.allocatedQuantity);
  const canIssue = ready.length > 0 && (request.allowPartial || full);
  // The empty "nothing sourced yet" state stays hidden (the workspace's
  // reviewed counter covers it), but mid-way progress explains the hold-up.
  if (!canIssue && ready.length === 0) return null;

  if (!canIssue) return <section className={`${panel} space-y-2`}>
    <h2 className="text-lg font-semibold">Prepare quotation</h2>
    <p className="text-sm text-gray-600">
      {ready.length} of {productCount} lines have verified allocations.
      {request.allowPartial
        ? ' Save a verified allocation for at least one requested line to prepare a quotation.'
        : ' Every requested line needs a verified allocation before a quotation can be prepared.'}
    </p>
  </section>;

  return <section className={`${panel} space-y-4`}>
    <h2 className="text-lg font-semibold">Prepare quotation</h2>
    <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const value = (key: string) => String(form.get(key) || '').trim();
        const amount = (key: string) => Number(value(key));
        void action.perform(async () => {
          const lines = ready.filter(({ itemId }) => !request.allowPartial || form.has(`include:${itemId}`))
            .map(({ itemId, sourcing }) => {
              const alternative = value(`alternative:${itemId}`);
              const quotedName = !alternative && sourceLines?.find(entry => entry.itemId === itemId)?.sourcing?.quotedName;
              return {
                requestItem: itemId,
                ...(quotedName && { quotedName }),
                quantity: sourcing?.pricing?.allocatedQuantity,
                unitPrice: amount(`price:${itemId}`),
                discountAmount: amount(`discount:${itemId}`),
                taxAmount: amount(`tax:${itemId}`),
                ...(alternative && { substitution: {
                  productName: alternative,
                  sizeName: value(`alternativeSize:${itemId}`),
                  reason: value(`alternativeReason:${itemId}`),
                } }),
              };
            });
          if (!lines.length) throw new Error('Select at least one line.');
          const path = `/admin/requests/${request._id}/quotes`;
          const { data } = await call<Quote>(`${path}/drafts`, 'POST', {
            lines,
            // A blank delivery fee lets the server price delivery with the
            // delivery system's zone rate for the business location.
            ...Object.fromEntries(quoteAmounts.map(([key]) => [key, value(key) === '' ? null : amount(key)])),
            validUntil: new Date(value('validUntil')).toISOString(),
            estimatedDeliveryDate: value('estimatedDeliveryDate'),
            paymentTerms: value('paymentTerms'),
            terms: value('terms'),
            pricingOverrideReason: value('pricingOverrideReason'),
          });
          openBusinessQuotation(data, path, call, onSaved);
          onSaved();
        }, 'Quotation draft saved.');
      }}>
        {ready.map(({ itemId, requested, sourcing }) => {
          const alternative = sourcing?.quotes.find(offer => offer.allocatedQuantity && offer.alternativeName);
          return <fieldset key={`${itemId}:${sourcing?.__v}`} className="rounded-lg border border-muted p-4">
            <legend className="px-2 font-semibold">{sourcing?.quotedName && !alternative
              ? <>{sourcing.quotedName} <span className="font-normal text-gray-600">(requested as {nameCase(requested.name)})</span></>
              : nameCase(requested.name)}</legend>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
              {request.allowPartial && <label className="flex items-center gap-2">
                <input name={`include:${itemId}`} type="checkbox" defaultChecked /> Include line
              </label>}
              <span>{sourcing?.pricing?.allocatedQuantity} {requested.unit} allocated</span>
              {sourcing?.pricing && <span>Landed cost {money(sourcing.pricing.landedCost)}</span>}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={`Unit price (${getCurrencySymbol()})`}><input name={`price:${itemId}`} type="number" min="0.01" step="0.01" className={inputClass} defaultValue={sourcing?.proposedUnitPrice || ''} /></Field>
              <Field label={`Line discount (${getCurrencySymbol()})`}><input name={`discount:${itemId}`} type="number" min="0" step="0.01" className={inputClass} defaultValue={sourcing?.pricing?.discount ?? (sourcing?.proposedUnitPrice && sourcing.pricing ? Math.round(sourcing.proposedUnitPrice * sourcing.pricing.allocatedQuantity * (sourcing.discountPercent || 0)) / 100 : '')} /></Field>
              <Field label={`Line tax (${getCurrencySymbol()})`}><input name={`tax:${itemId}`} type="number" min="0" step="0.01" className={inputClass}
                defaultValue={sourcing?.taxPercent && sourcing.proposedUnitPrice && sourcing.pricing
                  ? Math.round(sourcing.proposedUnitPrice * sourcing.pricing.allocatedQuantity * sourcing.taxPercent) / 100 : ''} /></Field>
              {alternative && <>
                <input type="hidden" name={`alternative:${itemId}`} value={alternative.alternativeName} />
                <p className="self-end pb-2 text-sm">Substitution <strong>{alternative.alternativeName}</strong></p>
                <Field label="Alternative size"><input name={`alternativeSize:${itemId}`} className={inputClass} maxLength={300}
                  defaultValue={alternative.alternativeSizeName} readOnly={Boolean(alternative.alternativeSizeName)} /></Field>
                <Field label="Substitution reason"><input name={`alternativeReason:${itemId}`} className={inputClass} maxLength={1000} /></Field>
              </>}
            </div>
          </fieldset>;
        })}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quoteAmounts.map(([key, name]) => <Field label={name} key={key}><input name={key} type="number" min="0" step="0.01" className={inputClass} /></Field>)}
          <Field label="Valid until"><input name="validUntil" type="datetime-local" className={inputClass} required /></Field>
          <Field label="Estimated delivery"><input name="estimatedDeliveryDate" type="date" defaultValue={request.deliveryDate} className={inputClass} /></Field>
          <Field label="Payment terms"><input name="paymentTerms" className={inputClass} maxLength={1000} /></Field>
        </div>
        <Field label="Terms and conditions"><textarea name="terms" className={inputClass} maxLength={4000} /></Field>
        {session?.user?.role === 'super_admin' && <Field label="Margin override reason"><input name="pricingOverrideReason" className={inputClass} maxLength={500} /></Field>}
        <Feedback error={action.failure} />
        {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
        <button type="submit" className={primary} disabled={action.working}>{action.working ? 'Saving…' : 'Save and preview quotation'}</button>
      </form>
  </section>;
}
