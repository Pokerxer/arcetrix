'use client';
import { useEffect, useRef } from 'react';
import { PiCheckBold, PiXBold } from 'react-icons/pi';
import { money } from '@/components/Merchandising/offers';
import { listBudget, listCoverage, listEntry, type ListEntry } from '@/lib/occasionListCoverage';
import { servingSize } from '@/lib/occasionQuantityPlan';
import { extrasCost } from '@/lib/wizardExtras';
import { WIZARD_EXTRAS_LABELS } from '@/lib/wizardBrief';
import { bottleSummary } from '@/lib/weddingBottleList';
import { WIZARD_PACE_LABELS, type WizardState } from '@/lib/wizardState';
import type { FineSuggestedLine } from '@/lib/wizardQuantities';
import { CATEGORY_ICONS, TYPE_ICONS } from './categoryIcons';
import RunningEstimate, { estimateLabel } from './RunningEstimate';
import type { WizardCatalogue } from './wizardSteps';
import { useListCandidates } from './usePastedListMatches';

type Props = {
  lines: FineSuggestedLine[];
  items: WizardState['items'];
  state: WizardState;
  sheetOpen: boolean;
  onSheetToggle: () => void;
  onAutomatic?: () => void;
  /** Empty-state copy — the types step asks for types, not categories. */
  emptyHint?: string;
  /** Running catalogue estimate (automatic list only). */
  estimate?: WizardCatalogue['estimate'];
  pricing?: boolean;
  /** Pasted rows under review, not yet added to `items`. */
  draftList?: ListEntry[];
  /** Budget cap (exact amount or the band's top), when the customer set one. */
  budget?: number;
};

/** "I already have a list": the guest plan per category with the bottles the
 * list already covers and what is still left, then the list cost against the
 * budget. Counts the rows under review AND the added list. Generic
 * "(assumed)" rows from automatic planning are not products and do not count. */
function ListProgress({ state, lines, items, draftList, budget }: { state: WizardState; lines: FineSuggestedLine[]; items: WizardState['items']; draftList: ListEntry[]; budget?: number }) {
  const own = items.filter(item => !item.fromSuggestions);
  const found = useListCandidates(own.flatMap(item => item.slug ? [item.slug] : []));
  const pending = own.filter(item => item.slug && !(item.slug in found)).length;
  const added = own.filter(item => !item.slug || item.slug in found)
    .map(item => listEntry(item.name, item.slug ? found[item.slug] : null, item.size, Number(item.quantity) || 0, item.unit));
  const entries = [...added, ...draftList].filter(entry => entry.units > 0);
  const planned = lines.filter(line => line.bottles > 0);
  const coverage = listCoverage(planned, key => servingSize(key, state.sparklingService).unitMl, entries);
  const extras = extrasCost(state, lines);
  const money$ = listBudget(entries, budget);
  const left = money$.left !== undefined ? money$.left - extras.total : undefined;
  const spent = money$.cost + extras.total;
  return <div className="space-y-4">
    {planned.length > 0 && <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">Guest plan · left to add</p>
      <ul className="mt-1 divide-y divide-gray-100">
        {coverage.lines.map(line => {
          const Icon = CATEGORY_ICONS[line.key as keyof typeof CATEGORY_ICONS];
          const done = line.left === 0;
          return <li key={line.key} className="flex items-center justify-between gap-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2.5">
              {Icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7c1d1d]/10 text-[#7c1d1d]" aria-hidden="true"><Icon className="h-4 w-4" /></span>}
              <span className="min-w-0">
                <span className="block text-sm text-gray-700">{line.label}</span>
                <span className="block text-[11px] leading-4 text-gray-500">{line.onList > 0 ? `${line.onList.toLocaleString('en-NG')} on your list · plan ≈ ${line.planned.toLocaleString('en-NG')}` : `Plan ≈ ${line.planned.toLocaleString('en-NG')}`}</span>
              </span>
            </span>
            {done
              ? <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-[#163a30]"><PiCheckBold className="h-3.5 w-3.5" aria-hidden="true" /><span className="text-sm">{line.extra > 0 ? `+${line.extra.toLocaleString('en-NG')} extra` : 'Covered'}</span></span>
              : <span className="shrink-0 text-right"><span className="block text-sm font-bold text-gray-950">{line.left.toLocaleString('en-NG')} left</span></span>}
          </li>;
        })}
      </ul>
    </div>}
    {coverage.others.length > 0 && <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">Also on your list</p>
      <ul className="mt-1 space-y-1">
        {coverage.others.map((entry, index) => <li key={`${entry.name}-${index}`} className="flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate text-sm text-gray-700">{entry.name}</span><span className="shrink-0 text-sm font-semibold text-gray-950">{entry.units.toLocaleString('en-NG')}</span></li>)}
      </ul>
    </div>}
    {(entries.length > 0 || Boolean(budget) || extras.total > 0) && <div className="rounded-xl border border-gray-200 px-3 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs text-gray-600">Your list so far</span>
        <span className="text-sm font-bold text-gray-950">≈ {money(money$.cost)}</span>
      </div>
      {extras.lines.map(line => <div key={line.key} className="mt-1 flex items-baseline justify-between gap-3">
        <span className="text-xs text-gray-600">{WIZARD_EXTRAS_LABELS[line.key]} ({line.detail})</span>
        <span className="text-sm font-bold text-gray-950">{money(line.total)}</span>
      </div>)}
      {money$.cap !== undefined && left !== undefined ? <>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <span className="text-xs text-gray-600">{left >= 0 ? 'Left in your budget' : 'Over your budget'}</span>
          <span className={`text-base font-bold ${left >= 0 ? 'text-[#163a30]' : 'text-red-700'}`}>≈ {money(Math.abs(left))}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`About ${Math.min(100, Math.round(spent / money$.cap * 100))}% of the ${money(money$.cap)} budget used`}>
          <span className={`block h-full ${left >= 0 ? 'bg-[#163a30]' : 'bg-red-700'}`} style={{ width: `${Math.min(100, Math.round(spent / money$.cap * 100))}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-gray-500">Budget {money(money$.cap)}</p>
      </> : <p className="mt-1 text-[11px] leading-4 text-gray-500">Choose a budget range on the Event step to see how much is left.</p>}
      {(money$.unpriced > 0 || pending > 0) && <p className="mt-1 text-[11px] leading-4 text-gray-500">{pending > 0 ? 'Checking prices… ' : ''}{money$.unpriced > 0 ? `${money$.unpriced} line${money$.unpriced === 1 ? '' : 's'} not priced yet (not found, or pack size to confirm).` : ''}</p>}
    </div>}
  </div>;
}

const honest = <p className="mt-4 rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-600">Planning estimates only — prices and stock are confirmed by our team or on the shop pages.</p>;

/** Live plan summary: desktop sticky aside plus a mobile bottom bar with a
 * breakdown sheet. Units always; the catalogue-sample cost estimate (≈ ₦X ·
 * ₦Y per guest) once prices are in — display only, never in the request. */
export default function EstimateSidebar({ lines, items, state, sheetOpen, onSheetToggle, onAutomatic, emptyHint, estimate, pricing, draftList = [], budget }: Props) {
  const guests = state.occasion === 'gifting' ? 0 : Number(state.guests) || 0;
  const automatic = state.buildMode === 'suggestions';
  const extrasTotal = extrasCost(state, lines);
  const counts = automatic ? lines.filter(line => line.bottles > 0) : items.map(item => ({ key: item.id, label: `${item.name}${item.size ? ` (${item.size})` : ''}`, bottles: Number(item.quantity) || 0, alcoholic: false }));
  const total = counts.reduce((sum, line) => sum + line.bottles, 0);
  const alcoholic = counts.filter(line => line.alcoholic).reduce((sum, line) => sum + line.bottles, 0);
  const alcoholFree = total - alcoholic;
  const closeSheet = useRef<HTMLButtonElement>(null);
  const sheetToggle = useRef<HTMLButtonElement>(null);
  // The mobile sheet is a NON-modal dialog (the page behind it stays live), so
  // no focus trap — but it takes focus when opened, Escape closes it, and
  // closing hands focus back to the toggle button.
  useEffect(() => {
    if (!sheetOpen) return;
    const toggle = sheetToggle.current;
    closeSheet.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onSheetToggle(); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); toggle?.focus({ preventScroll: true }); };
  }, [sheetOpen, onSheetToggle]);

  const body = <div className="space-y-4">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#7c1d1d]">{automatic ? 'Automatic guest plan' : 'Your bottle list'}</p>
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#163a30]"><span className="h-1.5 w-1.5 rounded-full bg-[#163a30]" aria-hidden="true" />{automatic ? 'Updates as you plan' : 'Manual quantities'}</p>
    </div>
    {state.guests && (() => {
      const total = Number(state.guests);
      const children = state.occasion === 'gifting' ? 0 : Number(state.children) || 0;
      const adults = Math.max(0, total - children);
      const who = state.occasion === 'gifting' ? `${total.toLocaleString('en-NG')} recipients` : children > 0 ? `${adults.toLocaleString('en-NG')} adults + ${children.toLocaleString('en-NG')} children` : `${total.toLocaleString('en-NG')} guests`;
      return <p className="text-sm leading-6 text-gray-600">{who} · {state.hours || '4'} hours · {WIZARD_PACE_LABELS[state.pace].toLowerCase()} pace · {state.alcoholPct}% drinkers</p>;
    })()}
    {automatic ? <p className="text-xs leading-5 text-gray-600">Quantities adjust to your selected drinks, guest numbers and hours. This same list goes to our team. Units use the stated assumed sizes; budget or stock gaps still need review.</p> : <div className="space-y-2 text-xs leading-5 text-gray-600"><p>You chose fixed bottle quantities. Switch to automatic planning to resize the complete list for your guests.</p><button type="button" onClick={onAutomatic} className="font-semibold text-[#7c1d1d] underline">Use automatic guest quantities (replaces this list)</button></div>}
    {!automatic && <ListProgress state={state} lines={lines} items={items} draftList={draftList} budget={budget} />}
    {!automatic ? null : counts.length ? <ul className="divide-y divide-gray-100 text-sm">
      {counts.map(line => {
        const Icon = CATEGORY_ICONS[line.key as keyof typeof CATEGORY_ICONS] ?? TYPE_ICONS[line.key as keyof typeof TYPE_ICONS];
        return <li key={line.key} className="flex items-center justify-between gap-3 py-2.5">
          <span className="flex min-w-0 items-center gap-2.5">
            {Icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7c1d1d]/10 text-[#7c1d1d]" aria-hidden="true"><Icon className="h-4 w-4" /></span>}
            <span className="text-gray-700">{line.label}</span>
          </span>
          <span className="shrink-0 font-bold text-gray-950">≈ {line.bottles.toLocaleString('en-NG')}</span>
        </li>;
      })}
    </ul> : <p className="text-sm text-gray-500">{emptyHint ?? 'No drinks selected yet — pick your categories to see the recommended quantities.'}</p>}
    {items.length > 0 && <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs leading-6 text-gray-700">Your list: {bottleSummary(items)}</p>}
    {automatic && total > 0 && <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-bold text-gray-950">Total: ≈ {total.toLocaleString('en-NG')} units</p>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`About ${Math.round((alcoholic / total) * 100)}% of the plan is alcoholic units`}>
        <span className="bg-[#7c1d1d]" style={{ width: `${Math.round((alcoholic / total) * 100)}%` }} />
        <span className="bg-[#d5b26b]" style={{ width: `${Math.round((alcoholFree / total) * 100)}%` }} />
      </div>
      <p className="mt-1.5 flex items-center justify-between text-[11px] text-gray-500"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#7c1d1d]" aria-hidden="true" />Alcoholic {alcoholic.toLocaleString('en-NG')}</span><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#d5b26b]" aria-hidden="true" />Non-alcoholic {alcoholFree.toLocaleString('en-NG')}</span></p>
    </div>}
    {automatic && total > 0 && <RunningEstimate estimate={estimate} guests={guests} pricing={pricing} />}
    {automatic && extrasTotal.lines.map(line => <p key={line.key} className="flex items-baseline justify-between gap-3 text-xs text-gray-700"><span className="text-xs">+ {WIZARD_EXTRAS_LABELS[line.key]} ({line.detail})</span><span className="text-sm font-bold text-gray-950">{money(line.total)}</span></p>)}
    {automatic && total > 0 && budget && estimate && estimate.cost > 0 ? (() => {
      const leftAuto = budget - estimate.cost - extrasTotal.total;
      return <p className={`text-xs font-semibold ${leftAuto >= 0 ? 'text-[#163a30]' : 'text-red-700'}`}>{leftAuto >= 0 ? `≈ ${money(leftAuto)} left in your ${money(budget)} budget` : `≈ ${money(-leftAuto)} over your ${money(budget)} budget`}</p>;
    })() : null}
    {honest}
  </div>;
  return <>
    <aside className="sticky top-28 hidden rounded-2xl border border-gray-200 bg-white p-5 lg:block" aria-label="Quantity estimate">{body}</aside>
    <div className="sticky bottom-3 z-30 lg:hidden">
      <button ref={sheetToggle} type="button" onClick={onSheetToggle} aria-expanded={sheetOpen}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-[0_12px_30px_rgba(0,0,0,0.14)] backdrop-blur">
        <span className="min-w-0 text-left">
          <span className="block text-[11px] font-medium text-gray-500">{automatic ? 'Estimated units' : 'Your bottle list'}</span>
          <span className="block text-sm font-bold leading-5 text-[#7c1d1d]">{!automatic ? bottleSummary(items) : total ? <>≈ {total.toLocaleString('en-NG')} units{estimateLabel(estimate) && <span className="block text-xs font-semibold text-gray-700">{estimateLabel(estimate).replace(/^\s*·\s*/, '')}</span>}</> : 'Choose drinks to estimate'}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#7c1d1d] px-4 py-2.5 text-xs font-bold text-white">View breakdown</span>
      </button>
      {sheetOpen && <div role="dialog" aria-label="Quantity breakdown"
        className="fixed inset-x-0 bottom-0 z-40 max-h-[85vh] overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-bold text-gray-950">Your breakdown</p>
          <button ref={closeSheet} type="button" onClick={onSheetToggle} aria-label="Close breakdown" className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200"><PiXBold aria-hidden="true" /></button>
        </div>
        {body}
      </div>}
    </div>
  </>;
}
