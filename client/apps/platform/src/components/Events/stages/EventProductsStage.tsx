'use client';
import Link from 'next/link';
import { linesSubtotal, type EventLine } from '@/lib/eventOffers';
import type { EventProductsProps } from '../stageProps';

const stepperButton = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-base font-bold text-gray-600 transition-colors hover:bg-[#fff8ec] disabled:cursor-not-allowed disabled:opacity-40';

export default function EventProductsStage({ lines, onQuantity, offersReady }: EventProductsProps) {
  const subtotal = linesSubtotal(lines);
  return <div className="space-y-5">
    <p className="text-sm leading-6 text-gray-600">Your requirement distributed across live marketplace bottles. Adjust any line — subtotals and the budget update immediately.</p>
    {!offersReady && <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-500">Loading live offers…</p>}
    {offersReady && !lines.length && <p className="rounded-xl bg-[#fff8ec] px-4 py-3 text-sm leading-6 text-gray-700">No requirements to price yet — go back and pick your categories, or set your guest numbers.</p>}
    {offersReady && lines.length > 0 && <ul className="divide-y divide-gray-100">
      {lines.map(line => {
        const offer = line.offer;
        return <li key={`${line.key}:${offer?.offerKey ?? 'spec'}`} className="py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-gray-950">{offer ? offer.name : `${line.label} — sourcing request`}</p>
              {offer ? <p className="mt-0.5 text-xs text-gray-500">{offer.size} · ₦{offer.price.toLocaleString('en-NG')} each{offer.sellerName ? ` · ${offer.sellerName}` : ''}</p>
                : <p className="mt-0.5 text-xs text-gray-500">No live offer right now — this line goes to our sourcing team as a specification.</p>}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label={`Decrease ${offer?.name ?? line.label}`} className={stepperButton} disabled={line.quantity <= 0}
                onClick={() => onQuantity(line.key, offer?.offerKey ?? null, line.quantity - 1)}>−</button>
              <span className="min-w-14 text-center text-sm font-bold text-gray-950">{line.quantity.toLocaleString('en-NG')}</span>
              <button type="button" aria-label={`Increase ${offer?.name ?? line.label}`} className={`${stepperButton} border-[#163a30]/30 bg-[#fff8ec] text-[#163a30]`}
                onClick={() => onQuantity(line.key, offer?.offerKey ?? null, line.quantity + 1)}>+</button>
              {offer && <span className="ml-2 min-w-24 text-right text-sm font-bold text-gray-950">₦{(offer.price * line.quantity).toLocaleString('en-NG')}</span>}
            </div>
          </div>
        </li>;
      })}
    </ul>}
    {lines.length > 0 && <p className="text-sm font-bold text-gray-950">Beverage subtotal: ₦{subtotal.toLocaleString('en-NG')}</p>}
    <p className="rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-600">Live prices come from the marketplace at planning time — the checkout confirms the final total. Unavailable lines go to our <Link href="/business/requests" className="font-semibold text-[#7c1d1d] underline">sourcing team</Link>.</p>
  </div>;
}
