'use client';
import { useMemo } from 'react';
import { money } from '@/components/Merchandising/offers';
import { budgetFit, guestsCovered, tierPlan, type FitLine, type TierId } from '@/lib/occasionBudgetFit';
import type { PlanningOffer } from '@/lib/occasionBudgetPlan';
import { servingSize } from '@/lib/occasionQuantityPlan';
import { picksFor } from '@/lib/wizardLivePlan';
import { linesPatch, plannedCategories } from '@/lib/wizardProductPicks';
import SavingsCard from './SavingsCard';
import type { FineSuggestedLine } from '@/lib/wizardQuantities';
import type { WizardState } from '@/lib/wizardState';

type Props = {
  state: WizardState;
  lines: FineSuggestedLine[];
  sample: PlanningOffer[];
  known: Record<string, PlanningOffer>;
  cap?: number;
  guests: number;
  onPatch: (value: Partial<WizardState>) => void;
};

const TIERS: Array<{ id: TierId; name: string; blurb: string }> = [
  { id: 'good', name: 'Good', blurb: 'Best-value brands' },
  { id: 'better', name: 'Better', blurb: 'Mid-range brands' },
  { id: 'best', name: 'Best', blurb: 'Top brands we sampled' },
];

const card = 'rounded-2xl border border-gray-200 bg-white p-4';
const action = 'min-h-[44px] rounded-xl px-4 text-sm font-semibold';

/** True when the customer's current picks are exactly these lines' rows. */
function isApplied(state: WizardState, lines: FitLine[]): boolean {
  const want = lines.flatMap(line => line.rows.filter(row => row.units > 0).map(row => `${row.offer.id}=${row.units}`)).sort();
  const have = [...new Set(state.categories)].flatMap(key => picksFor(state, key).map(pick => `${pick.id}=${pick.quantity}`)).sort();
  return want.length > 0 && want.join() === have.join();
}

const bottles = (line: FitLine) => line.rows.reduce((sum, row) => sum + row.units, 0);

/** Build-step budget tools, all deterministic and display-only until the
 * customer taps: Good/Better/Best packages (same quantities, three brand
 * levels), "Fit my budget" (closest total under the cap, every cut shown) and
 * "Ways to save" (SavingsCard). Applying writes picks — names, sizes,
 * quantities — never prices. */
export default function BudgetTools({ state, lines, sample, known, cap, guests, onPatch }: Props) {
  const categories = useMemo(() => plannedCategories(state, sample),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sample, JSON.stringify(lines.map(line => [line.key, line.bottles])), state.productPicks, state.productQuantities, state.productInputsKey]);
  const tiers = useMemo(() => TIERS.map(tier => ({ ...tier, ...tierPlan(categories, tier.id) })), [categories]);
  const fit = useMemo(() => (cap !== undefined && cap > 0 ? budgetFit(categories, cap) : undefined), [categories, cap]);
  const unpriced = lines.filter(line => line.bottles > 0 && !categories.some(category => category.key === line.key && category.offers.length));
  const distinct = new Set(tiers.map(tier => Math.round(tier.cost))).size > 1;
  const fitApplied = fit ? isApplied(state, fit.lines) : false;
  const cut = fit?.lines.filter(line => line.fittedMl < line.plannedMl - 1e-6) ?? [];

  return <section aria-labelledby="budget-tools-heading" className="mt-4 space-y-3">
    <h4 id="budget-tools-heading" className="text-sm font-bold text-gray-950">Compare packages &amp; fit your budget</h4>

    {distinct && <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
      {tiers.map(tier => {
        const applied = isApplied(state, tier.lines);
        const covers = cap !== undefined && guests > 0 ? guestsCovered(cap, tier.cost, guests) : 0;
        return <div key={tier.id} className={`${card} flex w-[78%] shrink-0 snap-start flex-col sm:w-auto ${applied ? 'border-[#7c1d1d] bg-[#fff8ec]' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#7c1d1d]">{tier.name}</p>
          <p className="text-xs text-gray-500">{tier.blurb}</p>
          <p className="mt-2 text-xl font-black tabular-nums text-gray-950">≈ {money(Math.round(tier.cost))}</p>
          {guests > 0 && <p className="text-xs font-semibold text-gray-600">≈ {money(Math.round(tier.cost / guests))} per guest</p>}
          {cap !== undefined && guests > 0 && <p className={`mt-1 text-[11px] font-semibold ${covers >= guests ? 'text-[#163a30]' : 'text-amber-700'}`}>
            {covers >= guests ? 'Within your budget' : `Your budget covers ≈ ${covers.toLocaleString('en-NG')} of ${guests.toLocaleString('en-NG')} guests`}
          </p>}
          <button type="button" disabled={applied} onClick={() => onPatch(linesPatch(state, tier.lines))}
            className={`${action} mt-3 w-full border ${applied ? 'border-[#7c1d1d] text-[#7c1d1d]' : 'border-gray-200 text-gray-800 hover:border-[#7c1d1d]/40'}`}>
            {applied ? 'Your current list' : `Use ${tier.name.toLowerCase()} brands`}
          </button>
        </div>;
      })}
    </div>}
    {distinct && <p className="text-[11px] leading-5 text-gray-500">Same quantities in every package — only the brands change. Prices are from our catalogue sample; using a package replaces the brands you picked.</p>}

    {fit && <div className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-gray-950">Fit my list to {money(fit.budget)}</p>
          <p className="mt-0.5 text-xs leading-5 text-gray-600">
            {fit.mode === 'upgraded' && 'Your whole guest plan fits — we step brands up to use your budget, without going over.'}
            {fit.mode === 'full' && 'Your whole guest plan fits using best-value brands and cases.'}
            {fit.mode === 'reduced' && 'Your whole plan does not fit, even with the cheapest brands and cases. To stay within budget these drinks are reduced by the same share:'}
            {fit.mode === 'impossible' && 'Not even one bottle of each drink fits this budget — send your request and our team will suggest options.'}
          </p>
        </div>
        {fit.mode !== 'impossible' && <p className="shrink-0 text-right"><span className="block text-xl font-black tabular-nums text-gray-950">≈ {money(Math.round(fit.cost))}</span>
          <span className="text-[11px] font-semibold text-gray-500">{money(Math.max(0, Math.round(fit.budget - fit.cost)))} left</span></p>}
      </div>
      {cut.length > 0 && <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-red-100 bg-red-50/40 text-xs">
        {cut.map(line => {
          const planned = Math.round(line.plannedMl / servingSize(line.key, state.sparklingService).unitMl);
          const share = Math.round((1 - line.fittedMl / line.plannedMl) * 100);
          return <li key={line.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="text-xs font-semibold text-gray-800">{line.label}</span>
            <span className="text-xs tabular-nums text-gray-700">{planned.toLocaleString('en-NG')} planned → <strong>{bottles(line).toLocaleString('en-NG')}</strong> bottles <span className="text-xs font-bold text-red-700">(−{share}% volume)</span></span>
          </li>;
        })}
      </ul>}
      {cut.length > 0 && <p className="mt-2 text-[11px] leading-5 text-amber-800">Reduced quantities may run short for {guests.toLocaleString('en-NG')} guests. Only applied when you tap below — you can reset to the full plan any time.</p>}
      {unpriced.length > 0 && <p className="mt-2 text-[11px] leading-5 text-gray-500">Not included (no catalogue price yet, quantities unchanged): {unpriced.map(line => line.label.toLowerCase()).join(', ')}.</p>}
      {fit.mode !== 'impossible' && <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" disabled={fitApplied} onClick={() => onPatch(linesPatch(state, fit.lines))}
          className={`${action} ${fitApplied ? 'border border-[#163a30] text-[#163a30]' : 'bg-[#7c1d1d] text-white hover:bg-[#571419]'}`}>
          {fitApplied ? 'Budget-fit list applied' : fit.mode === 'reduced' ? 'Apply the reduced list' : 'Apply this list'}
        </button>
        {fitApplied && fit.mode === 'reduced' && <button type="button" onClick={() => onPatch({ productQuantities: Object.fromEntries(Object.keys(state.productQuantities).map(id => [id, 0])) })}
          className="min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">Back to the full guest plan</button>}
      </div>}
    </div>}

    <SavingsCard state={state} lines={lines} sample={sample} known={known} cap={cap} guests={guests} onPatch={onPatch} />
  </section>;
}
