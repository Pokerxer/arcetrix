'use client';
import { GIFT_FORMATS, GIFT_LIMITS, giftBudgetTotal, giftModeOf, giftRecipients, newGiftGroup, type GiftFormat, type GiftGroup } from '@/lib/giftingPlan';
import type { WizardState } from '@/lib/wizardState';
import { Stepper } from './GuestsStep';

const label = 'text-[11px] font-bold uppercase tracking-wider text-gray-500';
const input = 'mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-[#7c1d1d] focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/20';

/**
 * Gifting recipients as groups (e.g. 3 clients with a hamper, 20 staff with a
 * bottle). Every edit writes `giftGroups`, mirrors the total into `guests`
 * (so validation, review and the request see the recipient count) and, when
 * any group has a budget, the naira total into `budgetAmount` (the planner's
 * live-offer sampling and budget tools use it). Math: lib/giftingPlan.ts.
 */
export default function GiftGroupsEditor({ state, error, onPatch }: { state: WizardState; error?: string; onPatch: (value: Partial<WizardState>) => void }) {
  // One person: a single gift card, recipients fixed at 1 (chosen on the Event step).
  const solo = giftModeOf(state.giftMode, state.guests) === 'one';
  const stored: GiftGroup[] = state.giftGroups?.length ? state.giftGroups : [newGiftGroup('g1', Number(state.guests) || 0)];
  const groups: GiftGroup[] = solo ? [{ ...stored[0], recipients: 1 }] : stored;

  function write(nextGroups: GiftGroup[]) {
    const next = solo ? nextGroups.slice(0, 1).map(group => ({ ...group, recipients: 1 })) : nextGroups;
    const total = giftBudgetTotal(next);
    onPatch({ giftGroups: next, guests: String(giftRecipients(next)), ...(total !== null ? { budgetAmount: String(total) } : {}) });
  }
  const update = (id: string, patch: Partial<GiftGroup>) => write(groups.map(group => (group.id === id ? { ...group, ...patch } : group)));
  const nextId = () => `g${Math.max(0, ...groups.map(group => Number(group.id.slice(1)) || 0)) + 1}`;

  const recipients = giftRecipients(groups);
  const items = groups.reduce((sum, group) => sum + group.recipients * GIFT_FORMATS[group.format].items, 0);
  const budget = giftBudgetTotal(groups);

  return <div className="mt-3 space-y-4">
    {groups.map((group, index) => {
      const base = `gift-group-${group.id}`;
      return <fieldset key={group.id} className="rounded-xl border border-gray-200 bg-white p-4">
        <legend className="sr-only">Recipient group {index + 1}</legend>
        <div className={`grid gap-4 ${solo ? '' : 'sm:grid-cols-[1.2fr_1fr]'}`}>
          <label className="block">
            <span className={label}>{solo ? 'Who is it for? (optional)' : 'Group name'}</span>
            <input id={`${base}-label`} className={input} value={group.label} maxLength={40} placeholder={solo ? 'e.g. My manager, Dad, Ada' : index === 0 ? 'e.g. Clients' : 'e.g. Staff'}
              onChange={event => update(group.id, { label: event.target.value })} />
          </label>
          {!solo && <div>
            <span className={label}>Recipients</span>
            <Stepper id={index === 0 ? 'wizard-guests' : `${base}-recipients`} value={String(group.recipients)} max={GIFT_LIMITS.maxRecipients}
              onValue={value => update(group.id, { recipients: Math.min(GIFT_LIMITS.maxRecipients, Number(value) || 0) })} suffix="people"
              errorId={index === 0 ? 'wizard-guests-error' : `${base}-error`} error={index === 0 ? error : undefined} increaseLabel="recipients" />
          </div>}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1.2fr]">
          <label className="block">
            <span className={label}>Budget per gift (₦, optional)</span>
            <input id={`${base}-budget`} className={input} inputMode="numeric" value={group.budget ? String(group.budget) : ''} placeholder="e.g. 25000"
              onChange={event => { const digits = event.target.value.replace(/\D/g, '').slice(0, 8); update(group.id, { budget: Math.min(GIFT_LIMITS.maxBudget, Number(digits) || 0) }); }} />
          </label>
          <div role="radiogroup" aria-label={`Gift format for group ${index + 1}`}>
            <span className={label}>Gift format</span>
            <div className="mt-1 flex flex-wrap gap-2">
              {(Object.keys(GIFT_FORMATS) as GiftFormat[]).map(format => <button key={format} type="button" role="radio" aria-checked={group.format === format}
                onClick={() => update(group.id, { format })}
                className={`min-h-11 rounded-full border px-3.5 text-xs font-semibold transition ${group.format === format ? 'border-[#7c1d1d] bg-[#fff8ec] text-[#7c1d1d]' : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'}`}>
                {GIFT_FORMATS[format].label}
              </button>)}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex min-h-11 items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" className="h-4 w-4 accent-[#7c1d1d]" checked={group.alcoholFree} onChange={event => update(group.id, { alcoholFree: event.target.checked })} />
            {solo ? 'They don’t drink alcohol' : 'These recipients don’t drink alcohol'}
          </label>
          {groups.length > 1 && <button type="button" onClick={() => write(groups.filter(entry => entry.id !== group.id))} className="min-h-11 text-xs font-semibold text-gray-600 underline hover:text-[#7c1d1d]">Remove group</button>}
        </div>
      </fieldset>;
    })}
    {solo ? <p className="text-xs text-gray-600" aria-live="polite">One gift · {items} {items === 1 ? 'item' : 'items'}{budget !== null ? ` · ₦${budget.toLocaleString('en-NG')} budget` : ''}{items === 1 ? ' — pick one drink on the next steps.' : ''}</p>
    : <div className="flex flex-wrap items-center justify-between gap-3">
      {groups.length < GIFT_LIMITS.maxGroups
        ? <button type="button" onClick={() => write([...groups, newGiftGroup(nextId())])} className="min-h-11 rounded-full border border-dashed border-gray-400 px-4 text-sm font-semibold text-gray-700 hover:border-[#7c1d1d] hover:text-[#7c1d1d]">+ Add a group</button>
        : <span className="text-xs text-gray-500">Up to {GIFT_LIMITS.maxGroups} groups.</span>}
      <p className="text-xs text-gray-600" aria-live="polite">
        {recipients} {recipients === 1 ? 'recipient' : 'recipients'} · {items} gift {items === 1 ? 'item' : 'items'}{budget !== null ? ` · ₦${budget.toLocaleString('en-NG')} total budget` : ''}
      </p>
    </div>}
  </div>;
}
