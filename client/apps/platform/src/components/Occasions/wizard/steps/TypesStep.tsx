'use client';
import { liveTypeLines } from '@/lib/wizardLivePlan';
import { WIZARD_TYPES, type WizardTypeId } from '@/lib/occasionCategories';
import type { WizardState } from '@/lib/wizardState';
import MixCard from '../MixCard';
import TotalEstimateCard, { estimateCardProps } from '../TotalEstimateCard';
import { CATEGORY_ICONS, TYPE_ICONS } from '../categoryIcons';
import type { StepProps } from '../wizardSteps';

const SCALE_STEP = 0.25;
const MIN_SCALE = 0.5;
const MAX_SCALE = 10;

/** Drink TYPES chosen before categories: selecting a type preselects its
 * usual drinks (refinable on the next step); deselecting it removes exactly
 * that type's categories. Water stays always planned through the engine.
 * Selected types carry a quantity stepper — a ×0.5–×3 adjustment that scales
 * that type's drinks proportionally inside the shared-pool plan. */
export default function TypesStep({ state, errors, onPatch, catalogue }: StepProps) {
  // Type totals come from the same live derivation the sidebar uses; the
  // "usual" row (scale reset to ×1) is the engine's untouched suggestion.
  const scaled = Object.fromEntries(liveTypeLines(state).map(line => [line.key, line.bottles]));
  const usual = Object.fromEntries(liveTypeLines({ ...state, typeScales: {} }).map(line => [line.key, line.bottles]));
  function toggle(id: WizardTypeId) {
    const type = WIZARD_TYPES.find(entry => entry.id === id);
    if (!type) return;
    const selected = state.types.includes(id);
    const types = selected ? state.types.filter(value => value !== id) : [...state.types, id];
    const removeSet = new Set<string>(type.fineIds);
    const categories = selected
      ? state.categories.filter(category => !removeSet.has(category))
      : [...state.categories, ...(type.defaults as readonly string[]).filter(defaultId => !state.categories.includes(defaultId as never))];
    const typeScales = { ...state.typeScales };
    if (selected) delete typeScales[id]; // a removed type's adjustment goes with it
    onPatch({ types, categories: categories as typeof state.categories, typeScales });
  }
  function adjust(id: WizardTypeId, direction: 1 | -1) {
    const current = state.typeScales?.[id] ?? 1;
    // Fine 0.25 steps near ×1 where precision matters; whole steps from ×2 up
    // so the full ×0.5–×10 range stays reachable without dozens of clicks.
    const step = current >= 2 ? 1 : SCALE_STEP;
    const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round((current + direction * step) * 100) / 100));
    onPatch({ typeScales: { ...state.typeScales, [id]: next } });
  }
  const hasNumbers = state.occasion !== 'gifting' && /^\d+$/.test(state.guests) && Number(state.guests) >= 1;
  // Read-only catalogue price estimate for the selected types — the same
  // public-offer sample the budget breakdown uses; prices never enter requests.
  const stepperButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40';
  return <div>
    <fieldset aria-label="Drink types">
      <legend className="text-sm font-bold text-gray-950">Which types of drinks will you serve?</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">{hasNumbers ? `Pick one or more types for ${Number(state.guests).toLocaleString('en-NG')} guests — each type preselects its usual drinks, and you refine the exact drinks on the next step.` : 'Pick one or more types — each type preselects its usual drinks, and you refine the exact drinks on the next step.'}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {WIZARD_TYPES.map(type => {
          const selected = state.types.includes(type.id);
          const Icon = TYPE_ICONS[type.id] ?? CATEGORY_ICONS['red-wine'];
          const scale = state.typeScales?.[type.id] ?? 1;
          const total = scaled[type.id] ?? 0;
          const usualTotal = usual[type.id] ?? 0;
          return <div key={type.id} className={`rounded-xl border ${selected ? 'border-[#7c1d1d] bg-[#fff8ec]' : 'border-gray-200 bg-white'}`}>
            <button type="button" aria-pressed={selected} onClick={() => toggle(type.id)}
              className={`flex w-full min-h-16 items-center gap-3 px-4 py-3 text-left ${selected ? '' : 'hover:border-[#7c1d1d]/40'}`}>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-[#7c1d1d]/10 text-[#7c1d1d]' : 'bg-gray-100 text-gray-500'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-bold ${selected ? 'text-[#7c1d1d]' : 'text-gray-950'}`}>{type.label}</span>
                <span className="block text-xs text-gray-500">{type.blurb}</span>
                <span className="block text-[11px] font-semibold text-gray-400">{type.fineIds.length} drinks inside · picks its usual {type.defaults.length} for you</span>
              </span>
              <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold ${selected ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : 'border-gray-300 bg-white text-transparent'}`}>✓</span>
            </button>
            {selected && hasNumbers && usualTotal > 0 && <div className="flex items-center justify-between gap-2 border-t border-[#7c1d1d]/10 px-4 py-2.5">
              <span className="min-w-0 text-[11px] leading-4 text-gray-500">Usual ≈ {usualTotal.toLocaleString('en-NG')} units{scale !== 1 ? <> · adjusted <span className="font-bold text-[#7c1d1d]">×{scale}</span></> : null}</span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-1.5 py-1" aria-label={`${type.label} quantity adjustment`}>
                <button type="button" aria-label={`Decrease ${type.label} quantity`} disabled={scale <= MIN_SCALE} onClick={() => adjust(type.id, -1)} className={`${stepperButton} border-gray-200 text-gray-700 hover:bg-gray-50`}>−</button>
                <span className="min-w-14 text-center text-sm font-bold tabular-nums text-gray-950">≈ {total.toLocaleString('en-NG')}</span>
                <button type="button" aria-label={`Increase ${type.label} quantity`} disabled={scale >= MAX_SCALE} onClick={() => adjust(type.id, 1)} className={`${stepperButton} border-[#7c1d1d] bg-[#7c1d1d] text-white hover:bg-[#571419]`}>+</button>
              </span>
            </div>}

          </div>;
        })}
      </div>
      {errors.types && <p id="wizard-types-error" role="alert" className="mt-2 text-xs text-red-700">{errors.types}</p>}
      <p className="mt-2 text-xs leading-5 text-gray-500">The +/− stepper scales a whole type up or down (×0.5 to ×10) when your crowd favours one type. Guest numbers, hours and drink preferences still apply, and you can fine-tune individual drinks on the next steps.</p>
      <TotalEstimateCard
        units={Object.values(scaled).reduce((sum, units) => sum + units, 0)}
        {...estimateCardProps(state, catalogue)}
        footnote={(catalogue?.estimate.cost ?? 0) > 0
          ? "Estimated from catalogue sample prices for each type's usual drinks and brands — you choose the exact bottles on the build step, and our team confirms prices before you pay anything."
          : "Quantities adjust to your types, guest numbers and hours. A price estimate appears once catalogue prices load."}
      />
      {hasNumbers && <MixCard state={state} onPatch={onPatch} catalogue={catalogue} />}
    </fieldset>
    {state.occasion !== 'gifting' && !state.types.includes('non-alcoholic') && <p className="mt-3 rounded-xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-700">Every celebration needs water and alcohol-free choices for children, drivers and guests who do not drink — include the non-alcoholic type so nobody is left out.</p>}
  </div>;
}
