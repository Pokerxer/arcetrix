'use client';
import { useCatalogueOffers } from '../useCatalogueOffers';
import { budgetCap, type PlanningOffer } from '@/lib/occasionBudgetPlan';
import { planEstimate } from '@/lib/wizardProductPicks';
import TotalEstimateCard from '../TotalEstimateCard';
import { money } from '@/components/Merchandising/offers';
import BrandPicker from './BrandPicker';
import { useMemo, useState } from 'react';
import type { FineSuggestedLine } from '@/lib/wizardQuantities';
import { livePlanLines, plansQuantities } from '@/lib/wizardLivePlan';
import { FINE_CATEGORY_LABELS, fineToGroup, type FineCategoryId } from '@/lib/occasionCategories';
import type { StepProps } from '../wizardSteps';
import BottleListPicker from './BottleListPicker';
import PasteListPanel from './PasteListPanel';
import BudgetTools from './BudgetTools';
import MixCard from '../MixCard';

type Props = StepProps;

export default function BuildListStep({ state, errors, onPatch, catalogue, onDraftList }: Props) {
  // Guest-plan occasions and gifting (per recipient) get recommended lines.
  const config = plansQuantities(state.occasion);
  const guests = Number(state.guests) || 0;
  const hours = Number(state.hours) || 0;
  const children = state.occasion === 'gifting' ? 0 : Number(state.children) || 0;
  // One catalogue sample for the picker, the budget breakdown and prices —
  // the shell's shared sample; standalone renders fetch their own.
  const own = useCatalogueOffers(state.categories, budgetCap(state.budgetAmount, state.budgetRange), !catalogue, state.priceTiers);
  const offersState = catalogue ?? own;
  // Fine-level recommended allocations (per category) — the "Recommended" numbers.
  const { lines, uncovered } = useMemo(() => {
    if (!config) return { lines: [] as FineSuggestedLine[], uncovered: [] as string[] };
    const fine = livePlanLines(state);
    const sizedGroups = new Set(fine.map(line => fineToGroup(line.key)));
    return { lines: fine, uncovered: state.categories.filter(id => !sizedGroups.has(fineToGroup(id))) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, state.categories, state.occasion, guests, hours, state.pace, children, state.alcoholPct, state.menPct, state.bufferPct, state.energyDrinkersPct, state.sparklingService, state.giftGroups, state.categoryWeights, state.typeScales, state.suggested, state.suggestionInputsKey, state.productQuantities, state.productPicks, state.productInputsKey]);

  const [activeKey, setActiveKey] = useState<FineCategoryId | null>(null);
  const active = activeKey && state.categories.includes(activeKey) ? activeKey : state.categories[0] ?? null;
  const activeLine = lines.find(line => line.key === active);
  // Every offer the customer has seen (sample + search results), so picked
  // brands keep their price after the search is cleared. Display only.
  const [ownKnown, setKnown] = useState<Record<string, PlanningOffer>>({});
  const known = catalogue?.known ?? ownKnown;
  const remember = catalogue?.remember ?? ((offers: PlanningOffer[]) => setKnown(prev => ({ ...prev, ...Object.fromEntries(offers.map(offer => [offer.id, offer])) })));
  const cap = budgetCap(state.budgetAmount, state.budgetRange);
  const estimate = useMemo(() => planEstimate(state, lines, offersState.offers, known),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, offersState.offers, known, state.productPicks, state.productQuantities, state.productInputsKey]);
  // Value brands help only if some type is priced above "cheap" or the
  // customer picked brands themselves (a budget alone already samples cheap).
  const canCheapen = state.types.some(type => state.priceTiers[type] && state.priceTiers[type] !== 'cheap')
    || Object.values(state.productQuantities).some(quantity => quantity > 0);
  const totalUnits = lines.reduce((sum, line) => sum + line.bottles, 0);

  if (!config) {
    return <div>
      <p className="rounded-xl bg-[#fff8ec] px-4 py-3 text-sm leading-6 text-gray-700">Recommended quantities are built for events and gifts. Enter the bottles you already know below and our team will size the rest with you.</p>
      <div className="mt-5"><BottleListPicker items={state.items} onChange={items => onPatch({ items })} /></div>
      {errors.build && <p role="alert" className="mt-2 text-xs text-red-700">{errors.build}</p>}
    </div>;
  }

  const pickable = state.categories.filter(key => offersState.offers.some(offer => offer.key === key));
  const unquoted = state.categories.filter(key => !pickable.includes(key) && !uncovered.includes(key));

  return <div className="space-y-5">
    <fieldset aria-label="How should we build your list?">
      <legend className="text-sm font-bold text-gray-950">How should we build your list?</legend>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" aria-pressed={state.buildMode === 'suggestions'} onClick={() => onPatch({ buildMode: 'suggestions' })}
          className={`relative min-h-12 rounded-xl border px-4 py-3 text-left text-sm ${state.buildMode === 'suggestions' ? 'border-[#7c1d1d] bg-[#fff8ec] text-[#7c1d1d]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#7c1d1d]/40'}`}>
          <span className="mb-1 inline-block rounded-full bg-[#163a30] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white sm:absolute sm:right-3 sm:top-3 sm:mb-0">Recommended</span>
          <span className="block font-semibold sm:pr-24">Suggest quantities for me</span>
          <span className="mt-0.5 block text-xs text-gray-500 sm:pr-24">{state.occasion === 'gifting' ? 'Your selected drinks and recipient groups keep this list up to date.' : 'Your selected drinks, guest count and hours keep this list up to date.'}</span>
        </button>
        <button type="button" aria-pressed={state.buildMode === 'own'} onClick={() => onPatch({ buildMode: 'own' })}
          className={`min-h-12 rounded-xl border px-4 py-3 text-left text-sm ${state.buildMode === 'own' ? 'border-[#7c1d1d] bg-[#fff8ec] text-[#7c1d1d]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#7c1d1d]/40'}`}>
          <span className="block text-sm font-semibold">I already have a list</span>
          <span className="mt-0.5 block text-xs text-gray-500">Paste it from WhatsApp or a note — we&apos;ll match each bottle to the shop.</span>
        </button>
      </div>
    </fieldset>

    {state.buildMode === 'suggestions' ? <div>
      <p className="mb-3 text-xs leading-5 text-gray-600">This is your live request list — no copying is needed. {state.occasion === 'gifting' ? 'Drink and recipient-group changes' : 'Category, guest and duration changes'} recalculate quantities automatically. Manual quantity adjustments reset when those inputs change.</p>
      {state.categories.length > 0 && <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        {/* left rail: the categories you chose */}
        <div className="-mx-4 flex min-w-0 snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 lg:flex-col lg:flex-nowrap lg:items-stretch [&::-webkit-scrollbar]:hidden">
          {state.categories.map(key => {
            const line = lines.find(entry => entry.key === key);
            const isActive = key === active;
            return <button key={key} type="button" aria-pressed={isActive} onClick={event => { setActiveKey(key); event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }}
              className={`flex min-h-[44px] min-w-0 shrink-0 snap-start items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm ${isActive ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : 'border-gray-200 bg-white text-gray-800 hover:border-[#7c1d1d]/40'}`}>
              <span className="truncate font-bold">{FINE_CATEGORY_LABELS[key as FineCategoryId] ?? key}</span>
              <span className={`shrink-0 text-[11px] font-semibold ${isActive ? 'text-white/80' : 'text-gray-400'}`}>{line ? `${line.bottles.toLocaleString('en-NG')} bottles` : '—'}</span>
            </button>;
          })}
        </div>
        {activeLine
          ? <BrandPicker state={state} line={activeLine} sample={offersState.offers} known={known} onKnown={remember} onPatch={onPatch} />
          : <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-500">Pick a category from the left to choose its brands.</p>}
      </div>}
      {unquoted.length > 0 && <p className="mt-3 rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">{unquoted.map(id => (FINE_CATEGORY_LABELS[id as FineCategoryId] ?? id).toLowerCase()).join(', ')}: no catalogue price yet — our team quotes these with your list.</p>}
      {uncovered.length > 0 && <p className="mt-3 rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">We don&apos;t have a planning row for {uncovered.map(id => (FINE_CATEGORY_LABELS[id as FineCategoryId] ?? id).toLowerCase()).join(', ')} on this occasion — mention what you need in your notes and the team will size it with you.</p>}
      {errors.build && <p role="alert" className="mt-2 text-xs text-red-700">{errors.build}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-xs font-semibold text-[#7c1d1d]">Your automatic list updates as you plan.</p>
        <button type="button" onClick={() => onPatch({ buildMode: 'own' })} className="min-h-[44px] text-sm font-semibold text-[#7c1d1d] underline">Paste my own list instead</button>
      </div>
      {estimate.cost > 0 && <TotalEstimateCard units={totalUnits} cost={estimate.cost} unpriced={estimate.unpriced.length}
        guests={guests} savings={estimate.savings}
        budget={cap !== undefined ? { label: 'Your budget', cap, over: Math.max(0, estimate.cost - cap) } : undefined}
        footnote="Catalogue sample prices for the brands shown, cases first where they are cheaper. Prices and stock may change — our team confirms the final list and price before you pay anything." />}
      {cap !== undefined && estimate.cost > cap && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfcfb8] bg-white px-4 py-3">
        {canCheapen ? <>
          <p className="text-xs leading-5 text-gray-700">Over budget? Price every drink with value brands first — the quantities stay the same, so nobody runs dry. This replaces the brands you picked.</p>
          <button type="button" onClick={() => onPatch({
            priceTiers: Object.fromEntries(state.types.map(type => [type, 'cheap'])),
            productQuantities: Object.fromEntries(Object.keys(state.productQuantities).map(id => [id, 0])),
          })} className="min-h-[44px] rounded-xl bg-[#7c1d1d] px-4 text-sm font-semibold text-white hover:bg-[#571419]">Switch to value brands</button>
        </> : <p className="text-xs leading-5 text-gray-700">This list is already priced with the cheapest brands we sampled. Send it anyway — our team can suggest a shorter event list, fewer spirits or alternatives that fit {money(cap)}.</p>}
      </div>}
      <MixCard state={state} onPatch={onPatch} catalogue={catalogue} />
      {estimate.cost > 0 && <BudgetTools state={state} lines={lines} sample={offersState.offers} known={known} cap={cap} guests={guests} onPatch={onPatch} />}
      <p className="mt-2 text-xs text-gray-500">{totalUnits.toLocaleString('en-NG')} bottles in your plan. Suggestions are planning estimates only — confirm availability, sizes and substitutions with our team before ordering.</p>
    </div> : <div className="space-y-4">
      {/* "I already have a list": paste → match → review, written into state.items */}
      <PasteListPanel items={state.items} onApply={items => onPatch({ items, buildMode: 'own' })} onDraft={onDraftList} />
      {errors.build && <p role="alert" className="mt-2 text-xs text-red-700">{errors.build}</p>}
    </div>}
  </div>;
}
