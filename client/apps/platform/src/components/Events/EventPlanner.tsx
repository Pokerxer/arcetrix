'use client';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Link from 'next/link';
import { nigeriaDate, occasionProfileFor } from '@/lib/occasionBrief';
import { FINE_CATEGORIES, FINE_CATEGORY_LABELS, type FineCategoryId } from '@/lib/occasionCategories';
import { OCCASION_LABELS } from '@/lib/occasionBrief';
import { clearEventState, eventReducer, hasEventProgress, initialEventState, readEventState, readSavedPlans, saveEventPlan, deleteSavedPlan, validateEventStage, writeEventState, EVENT_STAGE_IDS, type EventPlanState, type SavedEventPlan } from '@/lib/eventPlannerState';
import { allocateRequirement, budgetTracker, eventGroup, linesSubtotal, loadEventOffers, type EventLine, type PricedOffer } from '@/lib/eventOffers';
import { computeSuggestions, wizardConfigFor } from '@/lib/wizardQuantities';
import type { CalcConfig } from '@/lib/occasions/types';
import { useCart } from '@/context/CartContext';
import { useProcurement } from '@/context/ProcurementContext';
import { useAuth } from '@/context/AuthContext';
import { trackWizardComplete, trackWizardStep } from '@/lib/commercialEnquiry';
import type { EventStageProps, EventProductsProps } from './stageProps';
import { categoryMappingFor } from '@/lib/occasions/categoryRows';
import EventInfoStage from './stages/EventInfoStage';
import EventGuestsStage from './stages/EventGuestsStage';
import EventRequirementsStage from './stages/EventRequirementsStage';
import EventMethodStage from './stages/EventMethodStage';
import EventProductsStage from './stages/EventProductsStage';
import EventServicesStage from './stages/EventServicesStage';
import EventReviewStage from './stages/EventReviewStage';
import EventDoneStage from './stages/EventDoneStage';

const today = () => nigeriaDate();

/** Deterministic requirement per fine category — the same serving math as /occasions. */
function requirementFor(state: EventPlanState, fineId: FineCategoryId, config: CalcConfig | null): number {
  if (!config) return 0;
  const guests = Number(state.guests) || 0;
  const hours = Number(state.hours) || 0;
  if (guests < 1 || hours < 1) return 0;
  const children = Number(state.children) || 0;
  const group = eventGroup(fineId);
  const rowIds = categoryMappingFor(state.eventType)[group as keyof ReturnType<typeof categoryMappingFor>] ?? [];
  const rows = computeSuggestions(config, guests, hours, state.pace, children, state.alcoholPct, state.menPct)
    .filter(line => rowIds.includes(line.row.id));
  const total = rows.reduce((sum, line) => sum + line.bottles, 0);
  const siblings = FINE_CATEGORIES.filter(category => eventGroup(category.id) === group && state.categories.includes(category.id)).length;
  if (!total || !siblings) return 0;
  const floor = total >= siblings ? 1 : 0;
  return Math.max(floor, Math.round(total / siblings));
}

export default function EventPlanner() {
  const [state, dispatch] = useReducer(eventReducer, initialEventState);
  const [savedPlans, setSavedPlans] = useState<SavedEventPlan[]>([]);
  const [offers, setOffers] = useState<Partial<Record<FineCategoryId, PricedOffer[]>>>({});
  const [offersReady, setOffersReady] = useState(false);
  const [lines, setLines] = useState<EventLine[]>([]);
  const [restored, setRestored] = useState(false);
  const [todayStr, setTodayStr] = useState('');
  const [cartFeedback, setCartFeedback] = useState('');
  const startedRef = useRef(false);
  const { addToCart } = useCart();
  const { addItems, organization } = useProcurement();
  const { isAuthenticated, user } = useAuth();

  useEffect(() => {
    setTodayStr(today());
    const saved = readEventState();
    if (saved) { dispatch({ type: 'hydrate', value: saved }); setRestored(true); }
    setSavedPlans(readSavedPlans());
  }, []);

  useEffect(() => { if (todayStr) writeEventState(state); }, [state, todayStr]);

  // Live marketplace offers once the requirements stage is reachable.
  const offerKey = `${state.eventType}|${state.guests}|${state.categories.join(',')}`;
  const loadedOffersRef = useRef('');
  useEffect(() => {
    if (!state.guests || loadedOffersRef.current === offerKey) return;
    loadedOffersRef.current = offerKey;
    setOffersReady(false);
    let alive = true;
    loadEventOffers(state.categories).then(mapped => { if (alive) { setOffers(mapped); setOffersReady(true); } }).catch(() => { if (alive) setOffersReady(true); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerKey]);

  // Allocate recommended quantities across live offers.
  useEffect(() => {
    if (!state.guests || !offersReady) return;
    const config = wizardConfigFor(state.eventType);
    const next: EventLine[] = [];
    for (const fineId of state.categories) {
      const requirement = requirementFor(state, fineId, config);
      const categoryOffers = offers[fineId] ?? [];
      const allocated = allocateRequirement(requirement, categoryOffers);
      if (allocated.length) next.push(...allocated.map(line => ({ ...line, key: fineId, label: FINE_CATEGORY_LABELS[fineId] })));
      else if (requirement > 0) next.push({ key: fineId, label: FINE_CATEGORY_LABELS[fineId], quantity: requirement });
    }
    setLines(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offersReady, state.categories, state.guests, state.children, state.hours, state.pace, state.alcoholPct, state.menPct, state.eventType]);

  // Choosing the event type shares the guests across the profile: adults/children
  // split, gender mix and drink preference default from the occasion preset.
  const prevTypeRef = useRef(initialEventState.eventType);
  useEffect(() => {
    if (state.eventType === prevTypeRef.current) return;
    prevTypeRef.current = state.eventType;
    if (!state.eventType) return;
    const profile = occasionProfileFor(state.eventType);
    const guests = Number(state.guests) || 0;
    const children = guests > 0 ? Math.min(guests, Math.round((guests * (100 - profile.adultsPct)) / 100)) : Number(state.children) || 0;
    dispatch({ type: 'patch', value: { children: String(children), menPct: profile.menPct, alcoholPct: profile.alcoholPct } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.eventType]);

  const subtotal = useMemo(() => linesSubtotal(lines), [lines]);
  const budget = useMemo(() => budgetTracker(state.budget, subtotal), [state.budget, subtotal]);

  const onPatch = useCallback((patch: Partial<EventPlanState>) => dispatch({ type: 'patch', value: patch }), []);

  function onQuantity(key: string, offerKey: string | null, quantity: number) {
    setLines(current => current.map(line => (line.key === key && (line.offer?.offerKey ?? null) === offerKey ? { ...line, quantity: Math.max(0, Math.min(9999, quantity)) } : line)));
  }

  function next() {
    if (Object.keys(validateEventStage(state, todayStr || '1970-01-01')).length) return;
    if (!startedRef.current) { trackWizardStep(state.step as string, 'start'); startedRef.current = true; }
    trackWizardStep(state.step as string, 'complete');
    dispatch({ type: 'next', today: todayStr });
  }

  function addToCartAll() {
    const priced = lines.filter(line => line.offer && line.quantity > 0);
    if (!priced.length) { setCartFeedback('No priced bottles to add yet.'); return; }
    let failures = 0;
    for (const line of priced) {
      const offer = line.offer!;
      const result = addToCart(offer.product, offer.size, undefined, offer.sellerName, offer.sellerId, line.quantity, offer.sizeId);
      if (result && !result.success) failures++;
    }
    setCartFeedback(failures ? `${priced.length - failures} of ${priced.length} lines added — check the cart.` : `${priced.length} lines added to your cart. Checkout continues there.`);
  }

  function stageForSourcing() {
    if (!isAuthenticated || !['customer', 'admin', 'super_admin'].includes(user?.role ?? '')) { setCartFeedback('Sign in to send this plan to the sourcing team.'); return; }
    const spec = lines.map(line => ({
      product: line.offer?.productId || line.key,
      name: line.offer?.name ?? line.label,
      brand: line.offer?.brand,
      size: line.offer?.size ?? 'size to confirm',
      quantity: Math.max(1, Math.round(line.quantity)),
      unit: 'bottles',
      specifications: line.offer ? `Event order: ${state.eventType || 'event'}, ${state.city || 'city to confirm'}, ${state.date || 'date to confirm'}` : `Sourcing request for ${state.eventType || 'event'} — no live offer at planning time.`,
    }));
    const ok = addItems(spec);
    setCartFeedback(ok ? 'Sent to your business requests — the sourcing team takes it from there.' : 'Sign in and choose an organisation to stage this plan.');
  }

  function onSave() {
    setSavedPlans(saveEventPlan(state));
  }

  const stepIndex = EVENT_STAGE_IDS.indexOf(state.step);

  return <section aria-labelledby="event-planner-heading" className="rounded-2xl border border-gray-200 bg-white shadow-sm">
    <header className="border-b border-gray-100 px-6 pb-5 pt-6">
      <p className="rounded-lg bg-[#163a30] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide text-white">Smart event planner</p>
      <h2 id="event-planner-heading" className="mt-3 text-2xl font-bold tracking-tight text-gray-950">Plan, price and order your event drinks.</h2>
      <p className="mt-2 text-sm leading-6 text-gray-600">Live marketplace bottles, real quantities and your budget in one place — with our team on standby for anything unavailable.</p>
      {restored && hasEventProgress(state) && <p className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#fff8ec] px-4 py-2.5 text-xs text-gray-700">
        <span>Resumed the plan you started in this session.</span>
        <button type="button" onClick={() => { clearEventState(); dispatch({ type: 'reset' }); setRestored(false); }} className="font-semibold text-[#7c1d1d] underline">Start over</button>
      </p>}
    </header>
    <nav aria-label="Planner stages" className="flex flex-wrap gap-2 border-b border-gray-100 px-6 py-4">
      {EVENT_STAGE_IDS.map((stage, index) => (
        <button key={stage} type="button" disabled={index > stepIndex} onClick={() => dispatch({ type: 'goTo', step: stage })}
          aria-current={stage === state.step ? 'step' : undefined}
          className={`min-h-9 rounded-full border px-3 py-1.5 text-xs font-semibold ${index === stepIndex ? 'border-[#163a30] bg-[#163a30] text-white' : index < stepIndex ? 'border-[#163a30]/40 bg-white text-[#163a30] hover:bg-[#fff8ec]' : 'border-gray-200 bg-gray-50 text-gray-400'}`}>
          <span aria-hidden="true">{index < stepIndex ? '✓' : index + 1}</span> {stage[0].toUpperCase() + stage.slice(1)}
        </button>
      ))}
    </nav>
    <div className={`grid items-start gap-6 px-6 py-6 ${state.step === 'info' || state.step === 'guests' ? '' : 'lg:grid-cols-[1fr_320px]'}`}>
      <div className="min-w-0">
        {state.step === 'info' && <EventInfoStage state={state} onPatch={onPatch} today={todayStr} />}
        {state.step === 'guests' && <EventGuestsStage state={state} onPatch={onPatch} today={todayStr} />}
        {state.step === 'requirements' && <EventRequirementsStage state={state} onPatch={onPatch} today={todayStr} />}
        {state.step === 'method' && <EventMethodStage state={state} onPatch={onPatch} today={todayStr} />}
        {state.step === 'products' && <EventProductsStage state={state} onPatch={onPatch} today={todayStr} lines={lines} onQuantity={onQuantity} offersReady={offersReady} />}
        {state.step === 'services' && <EventServicesStage state={state} onPatch={onPatch} today={todayStr} />}
        {state.step === 'review' && <EventReviewStage state={state} onPatch={onPatch} today={todayStr} lines={lines} subtotal={subtotal} budget={budget} />}
        {state.step === 'done' && <EventDoneStage state={state} onPatch={onPatch} today={todayStr} lines={lines} subtotal={subtotal} budget={budget} onAddToCart={addToCartAll} onStage={stageForSourcing} cartFeedback={cartFeedback} onRestart={() => { clearEventState(); dispatch({ type: 'reset' }); setLines([]); trackWizardComplete(state.eventType); }} />}
        {state.step !== 'done' && <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-5">
          <button type="button" onClick={() => dispatch({ type: 'back' })} disabled={state.step === 'info'}
            className="min-h-11 rounded-full border border-gray-200 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40">Back</button>
          <button type="button" onClick={next}
            className="min-h-11 rounded-full bg-[#163a30] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#0f291f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163a30]">{state.step === 'review' ? 'Place my plan' : 'Continue'}</button>
          {Object.keys(validateEventStage(state, todayStr || '1970-01-01')).length > 0 && <p role="alert" className="text-xs text-red-700">Check the highlighted fields before continuing.</p>}
        </div>}
        {state.step !== 'done' && <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-gray-500">
          <button type="button" onClick={onSave} className="min-h-9 font-semibold text-[#163a30] underline">Save this plan</button>
          {savedPlans.length > 0 && <span>{savedPlans.length} saved plan{savedPlans.length === 1 ? '' : 's'} on this device</span>}
        </div>}
      </div>
      {state.step !== 'info' && state.step !== 'guests' && <EventSidebar state={state} lines={lines} subtotal={subtotal} budget={budget} savedPlans={savedPlans} onSavedLoad={plan => { dispatch({ type: 'hydrate', value: plan.state }); }} onSavedDelete={id => setSavedPlans(deleteSavedPlan(id))} />}
    </div>
  </section>;
}

function EventSidebar({ state, lines, subtotal, budget, savedPlans, onSavedLoad, onSavedDelete }: {
  state: EventPlanState; lines: EventLine[]; subtotal: number; budget: ReturnType<typeof budgetTracker>;
  savedPlans: SavedEventPlan[]; onSavedLoad: (plan: SavedEventPlan) => void; onSavedDelete: (id: string) => void;
}) {
  return <aside className="sticky top-28 rounded-2xl border border-gray-200 bg-white p-5" aria-label="Plan estimate">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#163a30]">Your plan</p>
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#163a30]"><span className="h-1.5 w-1.5 rounded-full bg-[#163a30]" aria-hidden="true" />Live prices</p>
    </div>
    {state.guests && <p className="mt-3 text-sm leading-6 text-gray-600">{Number(state.guests).toLocaleString('en-NG')} guests · {state.hours || '4'} hours · {state.pace} pace · {state.alcoholPct}% drinkers</p>}
    {lines.length ? <ul className="mt-3 divide-y divide-gray-100 text-sm">
      {lines.map(line => <li key={`${line.key}:${line.offer?.offerKey ?? 'spec'}`} className="py-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate text-gray-700">{line.offer ? line.offer.name : `${line.label} (to source)`}</span>
          <span className="shrink-0 font-bold text-gray-950">× {line.quantity.toLocaleString('en-NG')}</span>
        </div>
        {line.offer && <p className="mt-0.5 text-[11px] text-gray-500">{line.offer.size} · ₦{line.offer.price.toLocaleString('en-NG')} · {(line.offer.price * line.quantity).toLocaleString('en-NG')}</p>}
      </li>)}
    </ul> : <p className="mt-3 text-sm text-gray-500">No drinks selected yet — pick your categories to see the live bottles and prices.</p>}
    {subtotal > 0 && <p className="mt-3 text-sm font-bold text-gray-950">Beverage subtotal: ₦{subtotal.toLocaleString('en-NG')}</p>}
    {budget.budget !== null && <div className="mt-2">
      <p className={`text-xs font-semibold ${budget.status === 'over' ? 'text-red-700' : 'text-[#163a30]'}`}>
        {budget.status === 'over' ? `₦${Math.abs(budget.remaining ?? 0).toLocaleString('en-NG')} over your ₦${budget.budget.toLocaleString('en-NG')} budget` : `₦${(budget.remaining ?? 0).toLocaleString('en-NG')} left of ₦${budget.budget.toLocaleString('en-NG')}`}
      </p>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-gray-100">
        <span className="bg-[#163a30]" style={{ width: `${Math.min(100, Math.round((subtotal / budget.budget!) * 100))}%` }} />
      </div>
    </div>}
    {savedPlans.length > 0 && <div className="mt-4 border-t border-gray-100 pt-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Saved plans</p>
      <ul className="mt-2 space-y-2">
        {savedPlans.map(plan => <li key={plan.id} className="flex items-center justify-between gap-2 text-xs">
          <button type="button" onClick={() => onSavedLoad(plan)} className="min-h-8 truncate text-left font-semibold text-[#163a30] underline">{plan.state.name || 'Event plan'}</button>
          <button type="button" onClick={() => onSavedDelete(plan.id)} aria-label={`Delete ${plan.state.name || 'plan'}`} className="min-h-8 px-2 text-gray-400 hover:text-red-700">✕</button>
        </li>)}
      </ul>
    </div>}
    <p className="mt-4 rounded-xl bg-[#fff8ec] px-3 py-2.5 text-xs leading-5 text-gray-600">Live prices come from the marketplace at planning time — the final total is confirmed at checkout.</p>
  </aside>;
}
