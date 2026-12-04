'use client';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { money } from '@/components/Merchandising/offers';
import { packRate, packSaving, productLineCost, type PlanningOffer } from '@/lib/occasionBudgetPlan';
import { chosenRows, quantityPatch, resetPatch, sizePatch, togglePatch } from '@/lib/wizardProductPicks';
import { picksFor } from '@/lib/wizardLivePlan';
import { servingSize } from '@/lib/occasionQuantityPlan';
import type { FineSuggestedLine } from '@/lib/wizardQuantities';
import type { FineCategoryId } from '@/lib/occasionCategories';
import type { WizardState } from '@/lib/wizardState';
import { CATEGORY_ICONS } from '../categoryIcons';
import QuantityInput from './QuantityInput';
import ChosenBrandRow from './ChosenBrandRow';
import { catalogueSearchUrl, planningOffersFromProducts } from '../useCatalogueOffers';
import type { ProductType } from '@/types/product.types';
import { signalWithTimeout } from '@/lib/abortSignal';

const stepperButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-lg font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40';

type Props = {
  state: WizardState;
  line: FineSuggestedLine;
  sample: PlanningOffer[];
  known: Record<string, PlanningOffer>;
  onKnown: (offers: PlanningOffer[]) => void;
  onPatch: (value: Partial<WizardState>) => void;
};

function Thumb({ offer }: { offer: PlanningOffer }) {
  const Icon = CATEGORY_ICONS[offer.key as FineCategoryId];
  if (offer.image) return <Image src={offer.image} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain ring-1 ring-gray-100" />;
  return <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#fff8ec] text-[#7c1d1d]">{Icon && <Icon className="h-5 w-5" />}</span>;
}

function sizeLine(offer: PlanningOffer) {
  const priced = offer.price > 0 ? ` · ${money(offer.price)}` : '';
  const saving = packSaving(offer);
  const rate = packRate(offer);
  return `${offer.sizeLabel ?? `${offer.volumeMl}ml`}${priced}${saving > 0 ? ` · case of ${offer.packSize} ${money(offer.packPrice as number)}` : ''}${rate ? ` · ${money(rate.unitPrice)} each from ${rate.threshold}` : ''}`;
}

/** The build step's right panel for one category: chosen brands with
 * steppers, more catalogue brands to tap in, and a search for any brand. The
 * chosen set always covers the category's planned volume when brands are
 * added or removed; steppers fine-tune. Picks travel without prices. */
export default function BrandPicker({ state, line, sample, known, onKnown, onPatch }: Props) {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<PlanningOffer[] | null>(null);
  const [searchStatus, setSearchStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const own = sample.filter(offer => offer.key === line.key);
  const rows = chosenRows(state, line, own, known);
  // A chosen product's other sizes count as chosen: switching Ciroc to 70cl
  // must not bring the 1L back under "More brands" as another brand.
  const chosenIds = new Set(rows.flatMap(row => [row.offer.id, ...(row.offer.sizes ?? []).map(size => size.id)]));
  const customised = picksFor(state, line.key).length > 0;
  const total = rows.reduce((sum, row) => sum + row.units, 0);
  const cost = rows.every(row => row.offer.price > 0) ? rows.reduce((sum, row) => sum + productLineCost(row.offer, row.units), 0) : undefined;
  const others = (results ?? own).filter(offer => !chosenIds.has(offer.id));
  const alreadyIn = (results ?? []).filter(offer => chosenIds.has(offer.id)).length;
  const assumed = servingSize(line.key, state.sparklingService).unitMl;

  useEffect(() => {
    setTerm(''); setResults(null); setSearchStatus('');
  }, [line.key]);

  useEffect(() => {
    const q = term.trim();
    const origin = process.env.NEXT_PUBLIC_API_URL;
    if (q.length < 2 || !origin) { setResults(null); setSearchStatus(''); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearchStatus('Searching the catalogue…');
      try {
        const response = await fetch(catalogueSearchUrl(origin, line.key, { q, limit: 8 }), { signal: signalWithTimeout(controller.signal, 8000) });
        if (!response.ok) throw new Error('search failed');
        const body: { data?: { products?: ProductType[] } } = await response.json();
        const found = planningOffersFromProducts(body.data?.products ?? [], line.key);
        if (controller.signal.aborted) return;
        onKnown(found);
        setResults(found);
        setSearchStatus(found.length ? `${found.length} match${found.length === 1 ? '' : 'es'} for “${q}”` : `No in-stock ${line.label.toLowerCase()} matches “${q}” — add it in your notes and our team will source it.`);
        setSearchQuery(q);
      } catch {
        if (!controller.signal.aborted) setSearchStatus('Search is unavailable right now. Try again, or name the brand in your notes.');
      }
    }, 350);
    return () => { controller.abort(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, line.key]);

  function toggle(offer: PlanningOffer) {
    const patch = togglePatch(state, line, rows, offer);
    if (patch) onPatch(patch);
  }

  return <div className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_1px_2px_rgba(53,16,20,0.05)]">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-5 py-4">
      <div>
        <p className="text-base font-bold text-gray-950">{line.label}</p>
        <p className="text-xs text-gray-500">Planned: {line.bottles.toLocaleString('en-NG')} × {assumed}ml{customised ? ' (your brands)' : ''}</p>
      </div>
      {customised && <button type="button" onClick={() => onPatch(resetPatch(state, line.key))} className="min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">Reset to our suggestion</button>}
    </div>
    <div className="border-b border-gray-100 px-5 py-3">
      <label className="block text-xs font-semibold text-gray-700">Search any {line.label.toLowerCase()} brand
        <input type="search" value={term} onChange={event => setTerm(event.target.value)} maxLength={60}
          placeholder={`e.g. a brand you love`} className="mt-1 min-h-[44px] w-full rounded-xl border border-gray-200 px-3 text-[16px] sm:text-sm focus:border-[#7c1d1d] focus:outline-none" />
      </label>
      {searchStatus && <p role="status" className="mt-1.5 text-xs text-gray-500">{searchStatus}{alreadyIn > 0 && searchQuery ? ` · ${alreadyIn === results?.length ? 'already' : `${alreadyIn}`} in your list` : ''}</p>}
    </div>
    {rows.length > 0 ? <ul className="divide-y divide-gray-100" aria-label={`Chosen ${line.label} brands`}>
      {rows.map(({ offer, units }) => <ChosenBrandRow key={offer.id} offer={offer} units={units}
        canRemove={rows.length > 1} onRemove={() => toggle(offer)}
        onUnits={next => onPatch(quantityPatch(state, line, rows, offer.id, next))}
        onSize={size => {
          // The new size must stay switchable (and priced) once it is the pick.
          const chosen = { ...size, sizes: offer.sizes };
          onKnown([chosen]);
          onPatch(sizePatch(state, line, rows, offer.id, chosen));
        }} />)}
    </ul> : <div className="px-5 py-4">
      <p className="text-xs leading-5 text-gray-600">No catalogue brands sampled for this drink yet — search above, or our team will pick the brands with you. Adjust the quantity here and they will honour it.</p>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" aria-label={`Decrease ${line.label}`} className={`${stepperButton} border-gray-200 text-gray-700`}
          disabled={line.bottles <= 0} onClick={() => onPatch({ suggested: { ...state.suggested, [line.key]: Math.max(0, line.bottles - 1) } })}>−</button>
        <QuantityInput value={line.bottles} label={`${line.label} bottles`} className="text-[16px] sm:text-sm"
          onCommit={next => onPatch({ suggested: { ...state.suggested, [line.key]: line.alcoholic && line.bottles === 0 ? 0 : next } })} />
        <button type="button" aria-label={`Increase ${line.label}`} className={`${stepperButton} border-gray-200 text-gray-700`}
          disabled={line.alcoholic && line.bottles === 0} onClick={() => onPatch({ suggested: { ...state.suggested, [line.key]: line.bottles + 1 } })}>+</button>
      </div>
    </div>}
    {others.length > 0 && <div className="border-t border-gray-100 bg-gray-50/50 px-5 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{results ? 'Search results' : 'More brands'} — tap to add</p>
      <ul className="-mx-5 mt-2 flex snap-x gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] sm:overflow-visible sm:px-0 sm:pb-0">
        {others.slice(0, 8).map(offer => <li key={offer.id} className="w-[15.5rem] min-w-0 shrink-0 snap-start sm:w-auto">
          <button type="button" aria-pressed="false" onClick={() => toggle(offer)}
            className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-left hover:border-[#7c1d1d]/40">
            <Thumb offer={offer} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm font-semibold leading-5 text-gray-900">{offer.name}</span>
              <span className="block text-xs text-gray-500">{sizeLine(offer)}</span>
            </span>
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7c1d1d]/10 text-lg font-bold text-[#7c1d1d]">＋</span>
          </button>
        </li>)}
      </ul>
    </div>}
    {rows.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 bg-gray-50/60 px-5 py-3.5">
      <p className="text-sm font-bold text-gray-950">{line.label} total <span className="ml-1 text-xs font-semibold text-gray-500">{total.toLocaleString('en-NG')} bottles</span></p>
      {cost !== undefined && <p className="text-lg font-black tabular-nums text-gray-950">{money(cost)}</p>}
    </div>}
  </div>;
}
