'use client';
import { useMemo } from 'react';
import { money } from '@/components/Merchandising/offers';
import { budgetCap } from '@/lib/occasionBudgetPlan';
import { mixPercent, mixReasons } from '@/lib/occasionMix';
import { planningInputKey } from '@/lib/wizardLivePlan';
import { budgetMix, currentMix, selectedMixGroups } from '@/lib/wizardMix';
import type { WizardState } from '@/lib/wizardState';
import type { WizardCatalogue } from './wizardSteps';

type Props = { state: WizardState; onPatch: (patch: Partial<WizardState>) => void; catalogue?: WizardCatalogue };

const BAR: Record<string, string> = { wine: 'bg-[#7c1d1d]', beer: 'bg-[#d5b26b]', spirits: 'bg-[#163a30]', cocktails: 'bg-[#c26a4a]' };

/** How the shared alcohol pool is split across wine / beer / spirits / cans,
 * and why (adults who drink, crowd pace, event length). Over budget, offers
 * "Balance mix to my budget": the SAME number of drinks with share moved to
 * the cheapest-per-serving group — shown first, applied only on tap. */
export default function MixCard({ state, onPatch, catalogue }: Props) {
  const groups = selectedMixGroups(state);
  const cap = budgetCap(state.budgetAmount, state.budgetRange);
  const offers = catalogue?.offers ?? [];
  const balance = useMemo(() => budgetMix(state, offers, cap),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planningInputKey(state), offers, cap]);
  if (groups.length < 2 || state.occasion === 'gifting') return null;
  const hours = Number(state.hours) || 4;
  const adults = Math.max(0, (Number(state.guests) || 0) - (Number(state.children) || 0));
  const now = mixPercent(currentMix(state), groups);
  const next = balance ? mixPercent(balance.shares, groups) : [];
  const reasons = state.mixShares ? ['balanced to your budget — same number of drinks, more of the cheaper ones'] : mixReasons(hours, state.pace, adults, state.alcoholPct);

  return <div className="mt-3 rounded-2xl border border-gray-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#7c1d1d]">Your drinks mix</p>
      {state.mixShares && <button type="button" onClick={() => onPatch({ mixShares: undefined })} className="min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">Back to the automatic mix</button>}
    </div>
    <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={now.map(entry => `${entry.label} ${entry.pct}%`).join(', ')}>
      {now.map(entry => <span key={entry.group} className={BAR[entry.group]} style={{ width: `${entry.pct}%` }} />)}
    </div>
    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-gray-600">
      {now.map(entry => <span key={entry.group} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${BAR[entry.group]}`} aria-hidden="true" />{entry.label} {entry.pct}%</span>)}
    </p>
    {reasons.length > 0 && <p className="mt-2 text-xs leading-5 text-gray-600">Why: {reasons.join('; ')}.</p>}
    {state.mixShares && balance && !balance.fits && <p className="mt-2 text-xs leading-5 text-amber-800">Still ≈ {money(Math.round(balance.cost))} against {money(cap as number)} — on the build step, “Fit my list” can trim the rest and shows every cut.</p>}
    {!balance && !state.mixShares && cap !== undefined && (catalogue?.estimate.cost ?? 0) > cap && !catalogue?.loading && <p className="mt-2 text-xs leading-5 text-amber-800">Over your {money(cap)} budget — and moving drinks between wine, beer and cans would not make this list cheaper (we never move a party onto spirits to save money). On the build step, “Fit my list” or cheaper brands close the gap, showing every change.</p>}
    {balance && !state.mixShares && <div className="mt-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-3 py-3">
      <p className="text-xs leading-5 text-gray-700">
        Over your {money(cap as number)} budget by ≈ {money(Math.round(balance.baseCost - (cap as number)))}. Keep the same number of drinks and pour more of the cheaper ones:{' '}
        {next.map((entry, index) => <span key={entry.group}>{index ? ', ' : ''}<span className="whitespace-nowrap text-xs font-semibold">{entry.label} {now[index]?.pct}% → {entry.pct}%</span></span>)}
        {' '}— ≈ {money(Math.round(balance.cost))}{balance.fits ? ', within budget.' : '. Still over — the build step can fit the rest, showing every cut.'}
      </p>
      <button type="button" onClick={() => onPatch({ mixShares: balance.shares })} className="mt-2 min-h-[44px] rounded-xl bg-[#7c1d1d] px-4 text-sm font-semibold text-white hover:bg-[#571419]">Balance mix to my budget</button>
    </div>}
  </div>;
}
