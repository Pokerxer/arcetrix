'use client';
import { categoryPlan, type CategoryQuantity } from '@/lib/occasionQuantityPlan';
import { planningInputKey } from '@/lib/wizardLivePlan';
import { defaultCategoriesFor, topCategoryIds, wizardConfigFor } from '@/lib/wizardQuantities';
import Link from 'next/link';
import { useEffect } from 'react';
import { FINE_CATEGORIES, typeOfFine, WIZARD_TYPES, WIZARD_TYPE_IDS, type FineCategoryId } from '@/lib/occasionCategories';
import { WIZARD_PACE_LABELS, type WizardState } from '@/lib/wizardState';
import MixCard from '../MixCard';
import TotalEstimateCard, { estimateCardProps } from '../TotalEstimateCard';
import { CATEGORY_ICONS } from '../categoryIcons';
import type { StepProps } from '../wizardSteps';
import { useCategoryAvailability } from '../useCategoryAvailability';

type CategoryEstimate = { quantity: string | null; units: number; automaticUnits: number; alcoholic: boolean };

/** The customer's steppers apply in bottle space, on the SAME override source
 * the build step uses (`suggested` + the planning-input signature), so a
 * quantity set here carries into build, review and the request unchanged. */
function effectiveUnits(state: WizardState, line: CategoryQuantity): { units: number; overridden: boolean } {
  const override = state.suggestionInputsKey === planningInputKey(state) ? state.suggested?.[line.key] : undefined;
  const usable = typeof override === 'number' && Number.isSafeInteger(override) && override >= 0 && !(line.alcoholic && line.units === 0);
  return { units: usable ? override! : line.units, overridden: usable };
}

/** Cards show the quantity this drink is assigned: its share of the plan when
 * selected, or the full group quantity it would receive if chosen alone
 * (drinks.ng's per-card recommendation). Uncovered categories read honestly. */
function categoryEstimate(state: WizardState, fineId: FineCategoryId, selectedLine?: CategoryQuantity): CategoryEstimate | null {
  const config = wizardConfigFor(state.occasion);
  if (!config) return null;
  const guests = Number(state.guests) || 0;
  const hours = Number(state.hours) || 0;
  if (guests < 1 || hours < 1) return null;
  const children = state.occasion === 'gifting' ? 0 : Number(state.children) || 0;
  // Selected drinks show their real share of the current selection (with the
  // customer's stepper adjustments applied); unselected cards show what the
  // drink would receive ALONE — adding categories redistributes the pool, so
  // previewing an unselected drink inside the selection would shrink the other
  // cards' numbers and mislead.
  const selected = state.categories.includes(fineId);
  const line = selected && selectedLine ? selectedLine
    : categoryPlan({ guests, children, hours, pace: state.pace, alcoholPct: state.alcoholPct, categories: [fineId], bufferPct: state.bufferPct, energyDrinkersPct: state.energyDrinkersPct, sparklingService: state.sparklingService, weights: state.categoryWeights, typeScales: state.typeScales, mixShares: state.mixShares }).find(entry => entry.key === fineId);
  if (!line) return { quantity: 'Ask our team', units: 0, automaticUnits: 0, alcoholic: true };
  const { units, overridden } = selected && selectedLine ? effectiveUnits(state, line) : { units: line.units, overridden: false };
  let quantity: string | null = null;
  if (fineId === 'energy-drinks' && !state.energyDrinkersPct) quantity = 'Optional — set adult interest first';
  else if (fineId === 'mixers' && !state.categories.some(id => ['gin', 'vodka', 'tequila', 'whisky', 'brandy', 'rum', 'liqueurs', 'sake-soju'].includes(id))) quantity = 'Pours with spirits — 0 until spirits are picked';
  else if (fineId === 'syrups') quantity = 'Recipe ingredient — our team sets this';
  else quantity = `≈ ${units.toLocaleString('en-NG')} assumed units${overridden ? ' (adjusted)' : ''}`;
  return { quantity, units, automaticUnits: line.units, alcoholic: line.alcoholic };

}

export default function CategoriesStep({ state, errors, onPatch, catalogue }: StepProps) {
  function toggle(id: FineCategoryId) {
    const next = state.categories.includes(id) ? state.categories.filter(value => value !== id) : [...state.categories, id];
    onPatch({ categories: next });
  }
  // Only the fine categories inside the chosen types are offered; Popular
  // cards lead, then catalog order.
  const top = topCategoryIds(state.occasion);
  const chosenTypes = new Set(state.types);
  const scoped = FINE_CATEGORIES.filter(category => chosenTypes.has(typeOfFine(category.id)));
  const inTypes = [...scoped.filter(category => top.includes(category.id)), ...scoped.filter(category => !top.includes(category.id))];
  // Drinks the shop has no product in yet are not offered (confirmed empty
  // only — unknown/failed checks keep the card), and a hidden drink that was
  // already picked (type defaults, a saved plan) is dropped from the plan.
  const empty = useCategoryAvailability(inTypes.map(category => category.id));
  const ordered = inTypes.filter(category => !empty.has(category.id));
  const emptyKey = [...empty].sort().join(',');
  useEffect(() => {
    if (!emptyKey) return;
    const hidden = new Set(emptyKey.split(','));
    if (state.categories.some(id => hidden.has(id))) onPatch({ categories: state.categories.filter(id => !hidden.has(id)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emptyKey, state.categories.join(',')]);
  const hasNumbers = state.occasion !== 'gifting' && /^\d+$/.test(state.guests) && Number(state.guests) >= 1;
  const config = wizardConfigFor(state.occasion);
  const canSize = Boolean(config) && hasNumbers;
  // The automatic plan for the current selection with the customer's steppers
  // applied — the basis for the total estimate strip.
  const selectionPlan = canSize ? categoryPlan({ guests: Number(state.guests), children: state.occasion === 'gifting' ? 0 : Number(state.children) || 0, hours: Number(state.hours) || 0, pace: state.pace, alcoholPct: state.alcoholPct, categories: state.categories, bufferPct: state.bufferPct, energyDrinkersPct: state.energyDrinkersPct, sparklingService: state.sparklingService, weights: state.categoryWeights, typeScales: state.typeScales, mixShares: state.mixShares }) : [];
  const effective = selectionPlan.map(line => {
    const { units } = effectiveUnits(state, line);
    return { ...line, units, servings: units * line.unitMl / line.servingMl };
  });
  const selectedLineFor = (fineId: FineCategoryId) => effective.find(line => line.key === fineId);
  const totalUnits = effective.reduce((sum, line) => sum + line.units, 0);
  function adjust(id: FineCategoryId, delta: number) {
    const line = effective.find(entry => entry.key === id);
    if (!line) return;
    onPatch({ suggested: { ...state.suggested, [id]: Math.max(0, line.units + delta) } });
  }
  const stepperButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40';
  return <div>
    <fieldset aria-label="Drink categories">
      <legend className="text-sm font-bold text-gray-950">Which drinks will you serve?</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">{hasNumbers ? `These are the drinks inside your chosen types${state.types.length === 1 ? ` (${WIZARD_TYPES.find(type => type.id === state.types[0])?.label.toLowerCase()})` : ''} — each card shows what it is worth for ${Number(state.guests).toLocaleString('en-NG')} ${state.occasion === 'gifting' ? 'recipients' : 'guests'} at ${WIZARD_PACE_LABELS[state.pace].toLowerCase()} pace, and the estimate updates as you pick.` : 'These are the drinks inside your chosen types — include the non-alcoholic ones.'}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ordered.map(category => {
          const Icon = CATEGORY_ICONS[category.id];
          const selected = state.categories.includes(category.id);
          const estimate = categoryEstimate(state, category.id, selectedLineFor(category.id));
          const popular = top.includes(category.id);
          const showStepper = Boolean(estimate && selected && canSize && (estimate.units > 0 || !estimate.alcoholic));
          return <div key={category.id} className={`rounded-xl border ${selected ? 'border-[#7c1d1d] bg-[#fff8ec]' : 'border-gray-200 bg-white'}`}>
            <button type="button" aria-pressed={selected} onClick={() => toggle(category.id)}
              className={`flex w-full min-h-16 items-center gap-3 px-4 py-3 text-left ${selected ? '' : 'hover:border-[#7c1d1d]/40'}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-[#7c1d1d]/10 text-[#7c1d1d]' : 'bg-gray-100 text-gray-500'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className={`flex items-center gap-1.5 ${selected ? 'text-[#7c1d1d]' : 'text-gray-950'}`}>
                  <span className="truncate text-sm font-bold">{category.label}</span>
                  {popular && <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-gray-500">Popular</span>}
                </span>
                <span className="block text-xs text-gray-500">{estimate?.quantity ?? (state.occasion === 'gifting' ? 'Tell us your preferences' : 'Quantity on the next step')}</span>
              </span>
              <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${selected ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : 'border-gray-300 bg-white text-transparent'}`}>✓</span>
            </button>
            {showStepper && estimate && <div className="flex items-center justify-between gap-2 border-t border-[#7c1d1d]/10 px-4 py-2">
              <span className="min-w-0 text-[11px] leading-4 text-gray-500">Fine-tune for your list</span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-1.5 py-1" aria-label={`${category.label} quantity adjustment`}>
                <button type="button" aria-label={`Decrease ${category.label} quantity`} disabled={estimate.units <= 0} onClick={() => adjust(category.id, -1)} className={`${stepperButton} border-gray-200 text-gray-700 hover:bg-gray-50`}>−</button>
                <span className="min-w-12 text-center text-sm font-bold tabular-nums text-gray-950">≈ {estimate.units.toLocaleString('en-NG')}</span>
                <button type="button" aria-label={`Increase ${category.label} quantity`} disabled={estimate.alcoholic && estimate.automaticUnits === 0} onClick={() => adjust(category.id, 1)} className={`${stepperButton} border-[#7c1d1d] bg-[#7c1d1d] text-white hover:bg-[#571419]`}>+</button>
              </span>
            </div>}
          </div>;
        })}
      </div>
      {errors.categories && <p id="wizard-categories-error" role="alert" className="mt-2 text-xs text-red-700">{errors.categories}</p>}
      {totalUnits > 0 && <TotalEstimateCard
        units={totalUnits}
        {...estimateCardProps(state, catalogue)}
        footnote={(catalogue?.estimate.cost ?? 0) > 0
          ? "Estimated from catalogue sample prices for the usual brands of each drink. Stepper adjustments ride along to the build step and reset when guests, hours or preferences change; our team confirms the final prices."
          : "Stepper adjustments ride along to the build step and reset when guests, hours or preferences change. A price estimate appears once catalogue prices load."}
      />}
      {canSize && <MixCard state={state} onPatch={onPatch} catalogue={catalogue} />}
    </fieldset>
    {inTypes.length > 0 && ordered.length === 0 && <p className="mt-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">The shop has none of these drinks in stock yet — go back one step and pick another type.</p>}
    {inTypes.length === 0 && <p className="mt-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">No drink types chosen yet — go back one step and pick at least one type.</p>}
    {state.occasion !== 'gifting' && !state.types.includes('non-alcoholic') && <p className="mt-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">Every celebration needs water and alcohol-free choices for children, drivers and guests who do not drink — add the non-alcoholic type so nobody is left out.</p>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-gray-950">Not sure what to choose?</p>
        <p className="text-xs leading-5 text-gray-600">Start with our planners&apos; usual mix for this occasion — change anything afterwards.</p>
      </div>
      <button type="button" onClick={() => onPatch({ categories: defaultCategoriesFor(state.occasion).filter(id => !empty.has(id)), types: WIZARD_TYPE_IDS })}
        className="min-h-10 shrink-0 rounded-full border border-[#7c1d1d] px-4 py-2 text-xs font-bold text-[#7c1d1d] hover:bg-[#7c1d1d]/5">Let our team decide</button>
    </div>
    {state.occasion === 'gifting' && <p className="mt-4 rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">Gifting is planned per recipient rather than per guest. These choices become your drink preferences; for recipient-by-recipient quantities use the <Link href="/occasions/gifting" className="font-semibold text-[#7c1d1d] underline">gifting toolkit</Link>.</p>}
    {state.occasion === 'bulk' && <p className="mt-4 rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">Case buyers usually already know their bottles — you can skip straight to entering them on the next step.</p>}
  </div>;
}
