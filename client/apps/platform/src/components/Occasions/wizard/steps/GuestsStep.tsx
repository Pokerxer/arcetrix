'use client';
import { PiUserBold } from 'react-icons/pi';
import { occasionLabel } from '@/lib/occasionBrief';
import { WIZARD_PACE_LABELS, type WizardPace } from '@/lib/wizardState';
import type { StepProps } from '../wizardSteps';
import GiftGroupsEditor from './GiftGroupsEditor';

const paceCopy: Record<WizardPace, string> = {
  relaxed: 'Mostly toasting and one or two drinks each',
  mixed: 'A steady bar through the event',
  lively: 'A lively crowd that keeps the bar busy',
};
const stepperShell = 'flex min-h-12 items-center gap-2 rounded-xl border border-gray-300 bg-white px-2 focus-within:border-[#7c1d1d] focus-within:ring-2 focus-within:ring-[#7c1d1d]/15';
const stepperButton = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-base font-bold text-gray-600 transition-colors hover:bg-[#fff8ec] disabled:cursor-not-allowed disabled:opacity-40';
const stepperInput = 'w-full min-w-[3.5ch] border-0 bg-transparent p-0 text-center text-[16px] sm:text-sm font-bold text-gray-950 focus:outline-none focus:ring-0';
const sliderClass = 'mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-gray-200 accent-[#7c1d1d]';
const sliderLabel = 'text-[11px] font-bold uppercase tracking-wider text-gray-500';

/** Compact −/+ numeric stepper shared by the guests step and the planning detail. */
export function Stepper({ id, value, onValue, suffix, errorId, error, increaseLabel, max = 999 }: {
  id: string; value: string; onValue: (value: string) => void; suffix: string; errorId?: string; error?: string; increaseLabel: string; max?: number;
}) {
  const current = /^\d+$/.test(value) ? Number(value) : 0;
  return <div>
    <div className={stepperShell}>
      <button type="button" aria-label={`Decrease ${increaseLabel}`} className={stepperButton} disabled={current <= 0} onClick={() => onValue(String(Math.max(0, current - 1)))}>−</button>
      <input id={id} type="text" inputMode="numeric" className={stepperInput} value={value} onChange={event => onValue(event.target.value.replace(/[^\d]/g, ''))}
        aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined} />
      <span className="shrink-0 pr-1 text-xs text-gray-500">{suffix}</span>
      <button type="button" aria-label={`Increase ${increaseLabel}`} className={`${stepperButton} border-[#7c1d1d]/30 bg-[#fff8ec] text-[#7c1d1d]`} disabled={current >= max} onClick={() => onValue(String(Math.min(max, current + 1)))}>+</button>
    </div>
    {error && <p id={errorId} className="mt-1.5 text-xs text-red-700">{error}</p>}
  </div>;
}

function PersonArray({ count, tone }: { count: number; tone: string }) {
  return <span className="flex gap-1" aria-hidden="true">
    {Array.from({ length: 10 }, (_, index) => (
      <PiUserBold key={index} className={`h-4 w-4 ${index < count ? tone : 'text-gray-200'}`} />
    ))}
  </span>;
}

function Donut({ leftPct }: { leftPct: number }) {
  const clamped = Math.min(100, Math.max(0, leftPct));
  const circumference = 2 * Math.PI * 15.9155;
  return <svg viewBox="0 0 36 36" className="h-20 w-20 -rotate-90" role="img" aria-label={`Men ${clamped} percent, women ${100 - clamped} percent`}>
    <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#e5e7eb" strokeWidth="4" />
    <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#7c1d1d" strokeWidth="4"
      strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`} />
  </svg>;
}

export default function GuestsStep({ state, errors, onPatch }: StepProps) {
  const gifting = state.occasion === 'gifting';
  const total = /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
  const children = gifting ? 0 : (/^\d+$/.test(state.children) ? Number(state.children) : 0);
  const adults = Math.max(0, total - children);
  const adultsPct = total > 0 ? Math.round((adults / total) * 100) : 0;
  const menPct = Math.min(100, Math.max(0, Math.round(state.menPct)));
  const men = Math.round((adults * menPct) / 100);
  const women = Math.max(0, adults - men);
  const alcoholPct = Math.min(100, Math.max(0, Math.round(state.alcoholPct)));

  // The total is fixed once set: the two steppers trade against each other —
  // adults +1 takes one from children and vice versa (typing respects the same
  // rule; the first entry seeds the total).
  const onAdults = (value: string) => {
    const typed = Math.min(999, /^\d+$/.test(value) ? Number(value) : 0);
    const base = total > 0 ? total : typed;
    const nextAdults = Math.max(0, Math.min(typed, base));
    onPatch({ guests: String(base), children: String(base - nextAdults) });
  };
  const onChildren = (value: string) => {
    const typed = Math.min(999, /^\d+$/.test(value) ? Number(value) : 0);
    const base = total > 0 ? total : typed;
    const nextChildren = Math.max(0, Math.min(typed, base));
    onPatch({ guests: String(base), children: String(nextChildren) });
  };

  return <div className="space-y-6">
    <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-gray-950">{gifting ? 'Recipients' : 'Total guests'}</p>
        {total > 0 && <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700">{total.toLocaleString('en-NG')} {gifting ? (total === 1 ? 'recipient' : 'recipients') : (total === 1 ? 'person' : 'people')}</span>}
      </div>
      {gifting ? <>
        <p className="mt-1 text-xs leading-5 text-gray-600">{state.giftMode === 'one' || (!state.giftMode && state.guests === '1') ? 'Choose the gift format and, if you like, a budget. The format sets how many bottles the gift needs.' : 'Group recipients who get the same kind of gift — for example clients with a hamper and staff with one bottle. Each group’s format sets how many bottles the plan needs.'}</p>
        <GiftGroupsEditor state={state} error={errors.guests} onPatch={onPatch} />
      </> : <>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <span className={sliderLabel}>Adults (18+) · {total > 0 ? `${adultsPct}%` : '—'}</span>
            <Stepper id="wizard-guests" value={String(adults)} onValue={onAdults} suffix="adults" max={total}
              errorId="wizard-guests-error" error={errors.guests} increaseLabel="adults" />
          </div>
          <div>
            <span className={sliderLabel}>Children (under 18) · {total > 0 ? `${100 - adultsPct}%` : '—'}</span>
            <Stepper id="wizard-children" value={String(children)} onValue={onChildren} suffix="children" max={total}
              errorId="wizard-children-error" error={errors.children} increaseLabel="children" />
          </div>
        </div>
        {total > 0 && <p className="mt-3 text-xs leading-5 text-gray-500">Adults and children split the {total.toLocaleString('en-NG')} guests — adding one takes one from the other. Alcohol quantities are planned against the {adults.toLocaleString('en-NG')} adults; children count towards the non-alcoholic rows only.</p>}
        <label className="mt-4 block text-sm font-semibold text-gray-800" htmlFor="wizard-hours">Event length (hours) *
          <input id="wizard-hours" type="number" inputMode="numeric" min={1} max={12} step={1}
            className="mt-2 block w-32 rounded-lg border border-gray-300 px-3 py-2.5 text-[16px] sm:text-sm focus:border-[#7c1d1d] focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/15" value={state.hours}
            onChange={event => onPatch({ hours: event.target.value })} placeholder="e.g. 4"
            aria-invalid={errors.hours ? true : undefined} aria-describedby={errors.hours ? 'wizard-hours-error' : undefined} />
          {errors.hours && <p id="wizard-hours-error" className="mt-1.5 text-xs text-red-700">{errors.hours}</p>}
        </label>
      </>}
    </div>
    {!gifting && state.occasion && <p className="rounded-xl bg-[#fff8ec] px-4 py-3 text-xs leading-6 text-gray-600">Shared for {occasionLabel(state.occasion).toLowerCase()} — adjust anything; the quantities follow.</p>}

    {!gifting && <fieldset aria-label="Adult gender mix">
      <legend className="text-sm font-bold text-gray-950">Gender mix (adults)</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">Roughly how do your adult guests split? We nudge the beer and wine quantities with this balance — the team refines the exact split.</p>
      <div className="mt-4 grid items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
        <div>
          <p className="flex items-baseline gap-2"><span className="text-2xl font-bold text-[#7c1d1d]">{menPct}%</span><span className="text-xs font-semibold text-gray-600">men</span></p>
          <p className="text-xs text-gray-500">{men.toLocaleString('en-NG')}</p>
          <div className="mt-2 hidden sm:block"><PersonArray count={Math.round(menPct / 10)} tone="text-[#7c1d1d]" /></div>
        </div>
        <div className="mx-auto"><Donut leftPct={menPct} /></div>
        <div className="sm:text-right">
          <p className="flex items-baseline gap-2 sm:justify-end"><span className="text-2xl font-bold text-gray-900">{100 - menPct}%</span><span className="text-xs font-semibold text-gray-600">women</span></p>
          <p className="text-xs text-gray-500">{women.toLocaleString('en-NG')}</p>
          <div className="mt-2 justify-end hidden sm:flex"><PersonArray count={Math.round((100 - menPct) / 10)} tone="text-gray-800" /></div>
        </div>
      </div>
      <input id="wizard-men" type="range" min={0} max={100} step={5} value={menPct} onChange={event => onPatch({ menPct: Number(event.target.value) })}
        className={sliderClass} aria-label="Share of adult guests who are men" />
      <p className="mt-1 flex justify-between text-[11px] text-gray-400" aria-hidden="true"><span>All women</span><span>Even split</span><span>All men</span></p>
    </fieldset>}

    {!gifting && <fieldset aria-label="Drink preference">
      <legend className="text-sm font-bold text-gray-950">Adult drink preference</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">What share of your adult guests are likely to drink alcohol? Only adults count towards alcohol. Gender does not change quantities.</p>
      <div className="mt-3 flex items-baseline justify-between">
        <p className="text-3xl font-bold text-[#7c1d1d]">{alcoholPct}%<span className="ml-2 text-xs font-semibold text-gray-600">alcoholic</span></p>
        <p className="text-3xl font-bold text-[#163a30]">{100 - alcoholPct}%<span className="ml-2 text-xs font-semibold text-gray-600">non-alcoholic</span></p>
      </div>
      <input id="wizard-alcohol" type="range" min={0} max={100} step={5} value={alcoholPct} onChange={event => onPatch({ alcoholPct: Number(event.target.value) })}
        className={sliderClass} aria-label="Share of adult guests likely to drink alcohol" />
      <p className="mt-1 flex justify-between text-[11px] text-gray-400" aria-hidden="true"><span>Mostly non-alcoholic</span><span>Even split</span><span>Mostly alcoholic</span></p>
    </fieldset>}

    {!gifting && <fieldset aria-label="Crowd pace">
      <legend className="text-sm font-bold text-gray-950">How will the crowd drink?</legend>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {(Object.keys(WIZARD_PACE_LABELS) as WizardPace[]).map(pace => (
          <button key={pace} type="button" aria-pressed={state.pace === pace} onClick={() => onPatch({ pace })}
            className={`min-h-[44px] rounded-xl border px-4 py-2.5 text-left text-sm ${state.pace === pace ? 'border-[#7c1d1d] bg-[#fff8ec] text-[#7c1d1d]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#7c1d1d]/40'}`}>
            <span className="font-semibold">{WIZARD_PACE_LABELS[pace]}</span>
            <span className="mt-0.5 block text-xs leading-5 text-gray-500">{paceCopy[pace]}</span>
          </button>
        ))}
      </div>
    </fieldset>}
    <p className="flex items-center gap-2 text-xs leading-5 text-gray-500"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#163a30]" aria-hidden="true" />This helps us build the right plan for your event — everything stays adjustable later.</p>
  </div>;
}
