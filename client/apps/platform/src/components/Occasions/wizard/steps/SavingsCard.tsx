'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { money } from '@/components/Merchandising/offers';
import type { PlanningOffer } from '@/lib/occasionBudgetPlan';
import { allSavings, applySavings, listCost, savingIdeas, type SavingCategory } from '@/lib/occasionSavings';
import { chosenRows, rowsPatch } from '@/lib/wizardProductPicks';
import type { FineSuggestedLine } from '@/lib/wizardQuantities';
import type { WizardState } from '@/lib/wizardState';
import SwapIdeaCard, { SWAP_MS } from './SwapIdeaCard';

type Props = {
  state: WizardState;
  lines: FineSuggestedLine[];
  sample: PlanningOffer[];
  known: Record<string, PlanningOffer>;
  cap?: number;
  guests: number;
  onPatch: (value: Partial<WizardState>) => void;
};

type Snapshot = Pick<WizardState, 'productQuantities' | 'productPicks'>;
type Entries = ReturnType<typeof applySavings>;

const SHOWN = 4;
const STAGGER = 120;
const pickKey = (picks: Snapshot) => JSON.stringify(Object.entries(picks.productQuantities).filter(([, units]) => units > 0).sort());
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const KEYFRAMES = '@keyframes dh-swap-in{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}';

/** "Ways to save": deterministic swaps on the customer's current list that
 * never reduce how much is poured — cheaper brands, better-value bottle sizes,
 * folding onto a brand already chosen, and case round-ups that cost no more.
 * "Apply all" applies every idea, round after round, until none is left
 * ("Save up to" is that exact total); each is applied only on tap, and the last apply can be undone. Picks only — names,
 * sizes, quantities — never prices. */
export default function SavingsCard({ state, lines, sample, known, cap, guests, onPatch }: Props) {
  const [all, setAll] = useState(false);
  const [undo, setUndo] = useState<{ before: Snapshot; after: string } | null>(null);
  /** Idea id → stagger delay (ms) while its swap animation plays. */
  const [leaving, setLeaving] = useState<Record<string, number>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const categories = useMemo<SavingCategory[]>(() => lines.filter(line => line.bottles > 0).map(line => {
    const offers = sample.filter(offer => offer.key === line.key);
    return { key: line.key, label: line.label, rows: chosenRows(state, line, offers, known), offers };
  }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [lines, sample, known, state.productPicks, state.productQuantities, state.productInputsKey]);
  const ideas = useMemo(() => savingIdeas(categories), [categories]);
  const everything = useMemo(() => allSavings(categories), [categories]);
  const now = useMemo(() => listCost(categories), [categories]);
  const showUndo = undo && undo.after === pickKey(state);
  if (!ideas.length && !showUndo) return null;

  const total = everything.saving;
  const after = now - total;
  const over = cap !== undefined ? now - cap : undefined;
  const apply = (entries: Entries) => {
    const before = { productQuantities: state.productQuantities, productPicks: state.productPicks };
    const patch = rowsPatch(state, entries);
    setUndo({ before, after: pickKey(patch) });
    onPatch(patch);
  };
  const visible = all ? ideas : ideas.slice(0, SHOWN);
  const busy = Object.keys(leaving).length > 0;
  /** Play the swap on `ids` (staggered), then apply once; instant when the
   * customer prefers reduced motion. */
  const animate = (ids: string[], entries: Entries) => {
    if (busy) return;
    if (reducedMotion() || !ids.length) { apply(entries); return; }
    setLeaving(Object.fromEntries(ids.map((id, index) => [id, index * STAGGER])));
    timer.current = setTimeout(() => { setLeaving({}); apply(entries); }, (ids.length - 1) * STAGGER + SWAP_MS);
  };

  return <div className="rounded-2xl border border-gray-200 bg-white p-4">
    <style>{KEYFRAMES}</style>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-gray-950">Ways to save</p>
        <p className="mt-0.5 text-xs leading-5 text-gray-600">Swaps change the brand, bottle size or case — never how many drinks you pour.</p>
      </div>
      {total >= 1 && <p className="shrink-0 text-right"><span className="block text-xl font-black tabular-nums text-[#163a30]">Save up to {money(Math.round(total))}</span>
        {guests > 0 && <span className="text-[11px] font-semibold text-gray-500">≈ {money(Math.round(total / guests))} per guest</span>}</p>}
    </div>

    {ideas.length > 0 && cap !== undefined && <p className={`mt-2 text-xs leading-5 ${after <= cap ? 'text-[#163a30]' : 'text-amber-800'}`}>
      {over !== undefined && over <= 0 && `You are already within your ${money(cap)} budget — these leave ≈ ${money(Math.round(cap - after))} spare.`}
      {over !== undefined && over > 0 && after <= cap && `Doing all of these brings this list to ≈ ${money(Math.round(after))} — within your ${money(cap)} budget.`}
      {over !== undefined && over > 0 && after > cap && `Doing all of these brings this list to ≈ ${money(Math.round(after))} — still ≈ ${money(Math.round(after - cap))} over. “Fit my list” above can close the rest, showing every cut.`}
    </p>}

    {ideas.length > 0 && <ul className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] sm:overflow-visible sm:px-0 sm:pb-0">
      {visible.map(idea => <SwapIdeaCard key={idea.id} idea={idea} closes={over !== undefined && over > 0 && idea.saving >= over}
        leaving={idea.id in leaving} delay={leaving[idea.id] ?? 0} disabled={busy}
        onSwap={() => animate([idea.id], applySavings(categories, [idea]))} />)}
    </ul>}
    {ideas.length > SHOWN && <button type="button" onClick={() => setAll(value => !value)} disabled={busy} className="mt-2 min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">
      {all ? 'Show fewer' : `Show ${ideas.length - SHOWN} more`}
    </button>}

    <div className="mt-3 flex flex-wrap items-center gap-3">
      {(ideas.length > 1 || everything.rounds > 1) && <button type="button" disabled={busy} onClick={() => animate(visible.map(idea => idea.id), everything.entries)} className="min-h-[44px] rounded-xl bg-[#7c1d1d] px-4 text-sm font-semibold text-white hover:bg-[#571419] disabled:cursor-wait disabled:opacity-70">
        Apply all{total >= 1 ? ` — save ${money(Math.round(total))}` : ''}
      </button>}
      {showUndo && <button type="button" disabled={busy} onClick={() => { onPatch(undo.before); setUndo(null); }} className="min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">Undo last change</button>}
    </div>
    {!ideas.length && showUndo && <p className="mt-2 text-xs text-gray-600">No more savings on this list.</p>}
  </div>;
}
