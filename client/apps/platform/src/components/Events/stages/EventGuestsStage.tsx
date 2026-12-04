'use client';
import { Stepper } from '@/components/Occasions/wizard/steps/GuestsStep';
import { EVENT_PACE_LABELS, type EventPace } from '@/lib/eventPlannerState';
import type { EventStageProps } from '../stageProps';

const inputClass = 'mt-2 block w-32 rounded-lg border border-gray-300 px-3 py-2.5 text-base sm:text-sm focus:border-[#163a30] focus:outline-none focus:ring-2 focus:ring-[#163a30]/15';
const sliderClass = 'mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-gray-200 accent-[#163a30]';

const paceCopy: Record<EventPace, string> = {
  relaxed: 'Mostly toasting and one or two drinks each',
  mixed: 'A steady bar through the event',
  lively: 'A lively crowd that keeps the bar busy',
};

export default function EventGuestsStage({ state, onPatch }: EventStageProps) {
  const total = /^\d+$/.test(state.guests) ? Number(state.guests) : 0;
  const children = /^\d+$/.test(state.children) ? Number(state.children) : 0;
  const adults = Math.max(0, total - children);
  const adultsPct = total > 0 ? Math.round((adults / total) * 100) : 0;
  return <div className="space-y-5">
    <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-gray-950">Total guests</p>
        {total > 0 && <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-700">{total.toLocaleString('en-NG')} people</span>}
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Adults (18+) · {total > 0 ? `${adultsPct}%` : '—'}</span>
          <Stepper id="event-guests" value={String(adults)} max={total} suffix="adults" increaseLabel="adults"
            onValue={value => { const typed = Math.min(9999, Number(value) || 0); const base = total > 0 ? total : typed; const nextAdults = Math.max(0, Math.min(typed, base)); onPatch({ guests: String(base), children: String(base - nextAdults) }); }} />
        </div>
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Children (under 18) · {total > 0 ? `${100 - adultsPct}%` : '—'}</span>
          <Stepper id="event-children" value={String(children)} max={total} suffix="children" increaseLabel="children"
            onValue={value => { const typed = Math.min(9999, Number(value) || 0); const base = total > 0 ? total : typed; const nextChildren = Math.max(0, Math.min(typed, base)); onPatch({ children: String(nextChildren), guests: String(base) }); }} />
        </div>
      </div>
      <label className="mt-4 block text-sm font-semibold text-gray-800" htmlFor="event-hours">Event length (hours) *
        <input id="event-hours" type="number" inputMode="numeric" min={1} max={12} step={1} className={inputClass} value={state.hours} onChange={event => onPatch({ hours: event.target.value })} />
      </label>
    </div>
    <fieldset aria-label="Crowd pace">
      <legend className="text-sm font-bold text-gray-950">How will the crowd drink?</legend>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {(Object.keys(EVENT_PACE_LABELS) as EventPace[]).map(pace => (
          <button key={pace} type="button" aria-pressed={state.pace === pace} onClick={() => onPatch({ pace })}
            className={`min-h-11 rounded-xl border px-4 py-2.5 text-left text-sm ${state.pace === pace ? 'border-[#163a30] bg-[#fff8ec] text-[#163a30]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#163a30]/40'}`}>
            <span className="font-semibold">{EVENT_PACE_LABELS[pace]}</span>
            <span className="mt-0.5 block text-xs leading-5 text-gray-500">{paceCopy[pace]}</span>
          </button>
        ))}
      </div>
    </fieldset>
    <fieldset aria-label="Adult gender mix">
      <legend className="text-sm font-bold text-gray-950">Gender mix (adults)</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">Roughly how do your adult guests split? Beer and wine quantities follow this balance.</p>
      <p className="mt-3 flex items-baseline justify-between text-sm"><span className="font-bold text-[#163a30]">{state.menPct}% men</span><span className="font-bold text-gray-900">{100 - state.menPct}% women</span></p>
      <input type="range" min={0} max={100} step={5} value={state.menPct} onChange={event => onPatch({ menPct: Number(event.target.value) })} className={sliderClass} aria-label="Share of adult guests who are men" />
    </fieldset>
    <fieldset aria-label="Drink preference">
      <legend className="text-sm font-bold text-gray-950">Drink preference (overall)</legend>
      <p className="mt-1 text-xs leading-5 text-gray-500">Alcoholic quantities scale with the share of guests who drink.</p>
      <p className="mt-3 flex items-baseline justify-between text-sm"><span className="font-bold text-[#163a30]">{state.alcoholPct}% alcoholic</span><span className="font-bold text-[#163a30]">{100 - state.alcoholPct}% non-alcoholic</span></p>
      <input type="range" min={0} max={100} step={5} value={state.alcoholPct} onChange={event => onPatch({ alcoholPct: Number(event.target.value) })} className={sliderClass} aria-label="Share of guests likely to drink alcohol" />
    </fieldset>
    <p className="text-xs leading-5 text-gray-500">Everything stays adjustable — the plan recalculates as you change any number.</p>
  </div>;
}
