'use client';
import type { EventStageProps } from '../stageProps';

export default function EventMethodStage({ state, onPatch }: EventStageProps) {
  return <div className="space-y-5">
    <fieldset aria-label="Planning method">
      <legend className="text-sm font-bold text-gray-950">How should the plan be built?</legend>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" aria-pressed={state.planningMode === 'recommended'} onClick={() => onPatch({ planningMode: 'recommended' })}
          className={`relative min-h-14 rounded-xl border px-4 py-3 text-left text-sm ${state.planningMode === 'recommended' ? 'border-[#163a30] bg-[#fff8ec] text-[#163a30]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#163a30]/40'}`}>
          <span className="absolute right-3 top-3 rounded-full bg-[#163a30] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Recommended</span>
          <span className="block pr-24 font-semibold">Distribute my quantities</span>
          <span className="mt-0.5 block pr-24 text-xs text-gray-500">Your requirement is spread across the live marketplace bottles automatically.</span>
        </button>
        <button type="button" aria-pressed={state.planningMode === 'self'} onClick={() => onPatch({ planningMode: 'self' })}
          className={`min-h-14 rounded-xl border px-4 py-3 text-left text-sm ${state.planningMode === 'self' ? 'border-[#163a30] bg-[#fff8ec] text-[#163a30]' : 'border-gray-200 bg-white text-gray-700 hover:border-[#163a30]/40'}`}>
          <span className="block font-semibold">I&apos;ll set the quantities</span>
          <span className="mt-0.5 block text-xs text-gray-500">Start from the split and adjust every line yourself.</span>
        </button>
      </div>
      <p className="mt-3 text-xs leading-5 text-gray-500">You can change any line on the product step either way — the split is only the starting point.</p>
    </fieldset>
  </div>;
}
