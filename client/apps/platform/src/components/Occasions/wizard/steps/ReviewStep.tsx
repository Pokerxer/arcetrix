'use client';
import Image from 'next/image';
import Link from 'next/link';
import { PiCalendarBlankBold, PiClockBold, PiMapPinBold, PiNotePencilBold, PiUsersThreeBold, PiWalletBold, PiConfettiBold, PiPackageBold, PiQuestionBold } from 'react-icons/pi';
import { money } from '@/components/Merchandising/offers';
import type { FineCategoryId } from '@/lib/occasionCategories';
import { occasionLabel } from '@/lib/occasionBrief';
import { budgetCap } from '@/lib/occasionBudgetPlan';
import { WIZARD_PACE_LABELS, type WizardStepId } from '@/lib/wizardState';
import { writeOccasionDraft } from '@/lib/occasionDraft';
import type { OccasionReceipt } from '@/lib/occasionRequest';
import { wizardDraftPatch } from '@/lib/wizardBrief';
import { serviceSlug } from '@/lib/occasionServiceProducts';
import FinishChoice from './FinishChoice';
import { livePlanLines } from '@/lib/wizardLivePlan';
import { groupsCost, ownListGroups, reviewExtras, suggestionGroups, unitText, unitTotals, SOURCE_GROUP, type ReviewExtra, type ReviewGroup, type ReviewProduct } from '@/lib/wizardReview';
import { Stepper } from './GuestsStep';
import { EXTRA_ICONS } from './ExtrasStep';
import { CATEGORY_ICONS } from '../categoryIcons';
import { useListCandidates } from '../usePastedListMatches';
import type { StepProps } from '../wizardSteps';

type Props = StepProps & { onReceipt: (receipt: OccasionReceipt) => void; headingRef: React.Ref<HTMLHeadingElement>; onGoTo: (step: WizardStepId) => void };

const card = 'overflow-hidden rounded-2xl border border-gray-200 bg-white';
const editButton = 'inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-[#7c1d1d] underline underline-offset-4 hover:bg-[#fff8ec] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7c1d1d]';

function SectionHeader({ title, summary, onEdit, editLabel }: { title: string; summary?: string; onEdit: () => void; editLabel: string }) {
  return <div className="flex items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/70 px-4 py-2 sm:px-5">
    <div className="min-w-0">
      <p className="text-sm font-bold text-gray-950">{title}</p>
      {summary && <p className="text-xs leading-5 text-gray-600">{summary}</p>}
    </div>
    <button type="button" onClick={onEdit} className={editButton} aria-label={`${editLabel} — go back to that step`}>
      <PiNotePencilBold className="h-3.5 w-3.5" aria-hidden="true" /><span className="text-xs">{editLabel}</span>
    </button>
  </div>;
}

function Fact({ icon: Icon, label, value }: { icon: typeof PiMapPinBold; label: string; value: string }) {
  return <div className="flex min-w-0 items-start gap-2.5">
    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fff8ec] text-[#7c1d1d]" aria-hidden="true"><Icon className="h-4 w-4" /></span>
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">{label}</p>
      <p className="break-words text-sm font-semibold leading-5 text-gray-950">{value}</p>
    </div>
  </div>;
}

function Thumb({ image, name, category }: { image?: string; name: string; category?: FineCategoryId }) {
  const Icon = category ? CATEGORY_ICONS[category] : PiPackageBold;
  const frame = 'flex h-16 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-gray-200';
  if (image) return <span className={frame}><Image src={image} alt={name} width={56} height={64} className="h-full w-full object-contain p-1" /></span>;
  return <span aria-hidden="true" className={`${frame} bg-[#fff8ec] text-[#7c1d1d] ring-0`}>{Icon ? <Icon className="h-7 w-7" /> : <PiQuestionBold className="h-7 w-7" />}</span>;
}

const chip = 'whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold';

function ProductRow({ product, category }: { product: ReviewProduct; category?: FineCategoryId }) {
  const name = product.status === 'assumed' ? `${product.name} — brand to choose` : product.name;
  return <li className="px-4 py-3 sm:px-5">
    <div className="flex items-start gap-3">
      <Thumb image={product.image} name={product.name} category={category} />
      <div className="min-w-0 flex-1">
        {product.href
          ? <Link href={product.href} target="_blank" rel="noopener" className="line-clamp-3 text-sm font-bold leading-5 text-gray-950 hover:text-[#7c1d1d] hover:underline">{name}</Link>
          : <p className="line-clamp-3 text-sm font-bold leading-5 text-gray-950">{name}</p>}
        <p className="mt-0.5 text-xs text-gray-500">{product.size || 'Size to confirm'}{product.each ? ` · ${money(product.each)} each` : ''}</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {product.status === 'picked' && <span className={`${chip} bg-[#163a30]/10 text-[#163a30]`}>Your pick</span>}
          {product.status === 'listed' && <span className={`${chip} bg-[#163a30]/10 text-[#163a30]`}>From the shop</span>}
          {product.status === 'assumed' && <span className={`${chip} bg-[#fff8ec] text-[#7c1d1d]`}>Our team picks the brand</span>}
          {product.status === 'source' && <span className={`${chip} border border-dashed border-[#7c1d1d]/40 bg-[#fff8ec] text-[#7c1d1d]`}>Not in the shop — we’ll source it</span>}
          {product.unit === 'cases' && <span className={`${chip} bg-gray-100 text-gray-700`}>Pack size to confirm</span>}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-bold tabular-nums text-gray-950">{unitText(product.quantity, product.unit)}</p>
        <p className="mt-0.5 text-xs tabular-nums text-gray-600">{product.subtotal !== undefined ? `≈ ${money(product.subtotal)}` : 'Price to confirm'}</p>
      </div>
    </div>
    {product.basis && <div className="mt-2 sm:ml-[4.25rem]">
      <p className="text-[11px] font-semibold leading-4 text-gray-500">Suggested brands the estimate uses — our team confirms the final pick:</p>
      <ul className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {product.basis.map(entry => <li key={entry.id} className="flex items-center gap-2 rounded-lg bg-gray-50 px-1.5 py-1.5">
          <span className="flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white ring-1 ring-gray-200">
            {entry.image ? <Image src={entry.image} alt="" width={32} height={40} className="h-full w-full object-contain p-0.5" /> : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 block text-[11px] font-semibold leading-4 text-gray-800">{entry.name}</span>
            <span className="block text-[11px] leading-4 text-gray-500">{entry.size}</span>
          </span>
          <span className="shrink-0 pr-1 text-xs font-bold tabular-nums text-gray-950">× {entry.units.toLocaleString('en-NG')}</span>
        </li>)}
      </ul>
    </div>}
  </li>;
}

function DrinkGroup({ group }: { group: ReviewGroup }) {
  const Icon = group.category ? CATEGORY_ICONS[group.category] : group.key === SOURCE_GROUP ? PiQuestionBold : PiPackageBold;
  const totals = unitTotals([group]).map(entry => unitText(entry.quantity, entry.unit)).join(' · ');
  return <li>
    <div className="flex items-center justify-between gap-3 bg-[#fff8ec]/60 px-4 py-2 sm:px-5">
      <span className="flex min-w-0 items-center gap-2">
        {Icon && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7c1d1d]/10 text-[#7c1d1d]" aria-hidden="true"><Icon className="h-4 w-4" /></span>}
        <span className="text-sm font-bold leading-5 text-gray-950">{group.label}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-xs font-bold text-gray-950">{totals}</span>
        {group.planned ? <span className="block text-[11px] text-gray-500">Guest plan ≈ {group.planned.toLocaleString('en-NG')}</span> : null}
      </span>
    </div>
    <ul className="divide-y divide-gray-100">{group.products.map(product => <ProductRow key={product.id} product={product} category={group.category} />)}</ul>
  </li>;
}

function ExtraRow({ extra }: { extra: ReviewExtra }) {
  const Icon = EXTRA_ICONS[extra.key];
  return <li className="px-4 py-3 sm:px-5">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff8ec] text-[#7c1d1d]" aria-hidden="true"><Icon className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-5 text-gray-950">{extra.label}</p>
        {extra.detail && <p className="mt-0.5 text-xs leading-5 text-gray-500">{extra.detail}</p>}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-bold tabular-nums text-gray-950">{extra.quantity}</p>
        <p className="mt-0.5 text-xs tabular-nums text-gray-600">{extra.total !== undefined ? `≈ ${money(extra.total)}` : 'Priced by our team'}</p>
      </div>
    </div>
    {extra.products && <ul className="mt-2 space-y-2 sm:ml-[3.25rem]">
      {extra.products.map(entry => <li key={entry.id} className="flex items-center gap-3 rounded-xl bg-gray-50 px-2 py-2">
        <span className="flex h-12 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-gray-200">
          {entry.image ? <Image src={entry.image} alt={entry.name} width={40} height={48} className="h-full w-full object-contain p-0.5" /> : <Icon className="h-5 w-5 text-[#7c1d1d]" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={`/product/${entry.slug}`} target="_blank" rel="noopener" className="line-clamp-2 text-xs font-semibold leading-4 text-gray-950 hover:text-[#7c1d1d] hover:underline">{entry.name}</Link>
          <p className="text-[11px] text-gray-500">{entry.size ? `${entry.size} · ` : ''}{entry.price > 0 ? `${money(entry.price)} each` : 'Price to confirm'}</p>
        </div>
        <p className="shrink-0 text-xs font-bold tabular-nums text-gray-950">× {entry.quantity.toLocaleString('en-NG')}</p>
      </li>)}
    </ul>}
  </li>;
}

/** Final step (2 Dec 2026 redesign): the whole plan, nothing summarised away —
 * event facts, every drink grouped by category with its photo, size and
 * quantity, every add-on with its count, and an itemised estimate against the
 * budget; each section jumps back to its step. Then `FinishChoice` (3 Dec
 * 2026): add the shop rows to the real cart and pay, or send the list to an
 * agent through the shared request form (sign-in gate, UUID idempotency).
 * Prices are display only — the cart, `wizardNotes` and the items never carry
 * them. */
export default function ReviewStep({ state, onPatch, onReceipt, headingRef, onGoTo, catalogue }: Props) {
  const gifting = state.occasion === 'gifting';
  const guests = Number(state.guests) || 0;
  const children = gifting ? 0 : Number(state.children) || 0;
  const adults = Math.max(0, guests - children);
  const lines = livePlanLines(state);
  // Occasions without a guest plan (gifting) keep a hand-built list even in
  // "suggestions" mode — show that list, not an empty plan.
  const automatic = state.buildMode === 'suggestions' && lines.length > 0;
  const candidates = useListCandidates(automatic ? [] : state.items.flatMap(item => item.slug ? [item.slug] : []));
  const groups = automatic
    ? suggestionGroups(state, lines, catalogue?.offers ?? [], catalogue?.known ?? {})
    : ownListGroups(state.items, candidates, lines);
  const totals = unitTotals(groups);
  const productCount = groups.reduce((sum, group) => sum + group.products.length, 0);
  const extras = reviewExtras(state, lines);
  const own = groupsCost(groups);
  const drinksCost = automatic ? catalogue?.estimate.cost ?? 0 : own.cost;
  const unpriced = automatic ? catalogue?.estimate.unpriced.length ?? 0 : own.unpriced;
  const extrasTotal = extras.reduce((sum, extra) => sum + (extra.total ?? 0), 0);
  const total = drinksCost + extrasTotal;
  const budget = budgetCap(state.budgetAmount, state.budgetRange);
  const left = budget ? budget - total : undefined;
  const pricing = automatic ? catalogue?.loading : state.items.some(item => item.slug && !(item.slug in candidates));

  const who = gifting ? `${guests.toLocaleString('en-NG')} recipients`
    : `${guests.toLocaleString('en-NG')} guests${children > 0 ? ` (${adults.toLocaleString('en-NG')} adults, ${children.toLocaleString('en-NG')} children)` : ''}`;
  const date = state.date ? new Date(`${state.date}T12:00:00`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : 'Date not set';

  return <div className="space-y-4">
    <div>
      <h3 className="text-lg font-bold text-gray-950">Review your plan</h3>
      <p className="mt-1 text-sm leading-6 text-gray-600">Check each section and tap Edit to change it. At the bottom, choose how to finish: put what the shop has in your cart and pay now, or send the whole list to an agent who sources the rest and comes back with the total.</p>
    </div>

    <section className={card} aria-labelledby="review-event">
      <h4 id="review-event" className="sr-only">Event</h4>
      <SectionHeader title="Event" onEdit={() => onGoTo('event')} editLabel="Edit event" />
      <div className="grid grid-cols-1 gap-4 px-4 py-4 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:px-5">
        <Fact icon={PiConfettiBold} label="Occasion" value={state.occasion ? occasionLabel(state.occasion) : 'Not set'} />
        <Fact icon={PiCalendarBlankBold} label="Date" value={date} />
        <Fact icon={PiMapPinBold} label="Where" value={`${state.city || 'City not set'}${state.venue.trim() ? ` · ${state.venue.trim()}` : ''}`} />
        <Fact icon={PiUsersThreeBold} label={gifting ? 'Recipients' : 'Guests'} value={guests ? who : 'Not set'} />
        {!gifting && <Fact icon={PiClockBold} label="Length" value={state.hours ? `${state.hours} hours · ${WIZARD_PACE_LABELS[state.pace].toLowerCase()} pace` : 'Not set'} />}
        <Fact icon={PiWalletBold} label="Budget" value={state.budgetRange || (budget ? money(budget) : 'Not set')} />
      </div>
      {!gifting && <div className="flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-gray-100 px-4 py-3 sm:px-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Change the number of guests</p>
          <div className="mt-1 w-56 max-w-full"><Stepper id="wizard-review-guests" value={state.guests} suffix="guests" increaseLabel="guests in the plan"
            onValue={value => {
              // Write the draft synchronously so the request form's restore (which
              // runs before this parent's effects) reads the fresh plan.
              const nextGuests = Math.max(1, Math.min(999, Number(value) || 0));
              const nextChildren = Math.min(Number(state.children) || 0, nextGuests);
              writeOccasionDraft('general', wizardDraftPatch({ ...state, guests: String(nextGuests), children: String(nextChildren) }));
              onPatch({ guests: String(nextGuests), children: String(nextChildren) });
            }} /></div>
        </div>
        <p className="pb-3 text-xs leading-5 text-gray-500">{automatic ? 'Quantities, add-ons and the estimate update as you change this.' : 'Add-ons and the guest plan update; your own list stays as you wrote it.'}</p>
      </div>}
    </section>

    <section className={card} aria-labelledby="review-drinks">
      <h4 id="review-drinks" className="sr-only">Drinks</h4>
      <SectionHeader title={automatic ? 'Drinks — automatic guest plan' : 'Drinks — your list'}
        summary={productCount ? `${totals.map(entry => unitText(entry.quantity, entry.unit)).join(' · ')} · ${productCount} line${productCount === 1 ? '' : 's'}` : undefined}
        onEdit={() => onGoTo('build')} editLabel="Edit drinks" />
      {groups.length
        ? <ul className="divide-y divide-gray-200">{groups.map(group => <DrinkGroup key={group.key} group={group} />)}</ul>
        : <p className="px-4 py-4 text-sm text-gray-600 sm:px-5">No drinks yet — go back and build your list.</p>}
      {automatic && groups.some(group => group.products.some(product => product.status === 'assumed')) && <p className="border-t border-gray-100 px-4 py-2.5 text-[11px] leading-5 text-gray-500 sm:px-5">“Brand to choose” rows go to our team as the quantity only; pick brands on the Drinks step if you want specific bottles.</p>}
    </section>

    <section className={card} aria-labelledby="review-extras">
      <h4 id="review-extras" className="sr-only">Extras and notes</h4>
      <SectionHeader title="Extras & notes" summary={extras.length ? `${extras.length} add-on${extras.length === 1 ? '' : 's'}` : undefined} onEdit={() => onGoTo('extras')} editLabel="Edit extras" />
      {extras.length
        ? <ul className="divide-y divide-gray-100">{extras.map(extra => <ExtraRow key={extra.key} extra={extra} />)}</ul>
        : <p className="px-4 py-4 text-sm text-gray-600 sm:px-5">No add-ons — drinks only.</p>}
      <div className="border-t border-gray-100 px-4 py-3 sm:px-5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Your notes</p>
        <p className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-gray-700">{state.notes.trim() || 'No notes added.'}</p>
      </div>
    </section>

    <section className="overflow-hidden rounded-2xl bg-[#163a30] text-white" aria-labelledby="review-estimate">
      <div className="px-4 py-4 sm:px-5">
        <h4 id="review-estimate" className="text-sm font-bold text-white">Estimated cost</h4>
        <dl className="mt-3 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-white/80">Drinks{totals.length ? ` (${totals.map(entry => unitText(entry.quantity, entry.unit)).join(', ')})` : ''}</dt>
            <dd className="shrink-0 text-sm font-bold tabular-nums text-white">{pricing && !drinksCost ? 'Checking prices…' : `≈ ${money(drinksCost)}`}</dd>
          </div>
          {extras.filter(extra => extra.total !== undefined).map(extra => <div key={extra.key} className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-white/80">{extra.label} <span className="text-xs text-white/60">({extra.quantity})</span></dt>
            <dd className="shrink-0 text-sm font-bold tabular-nums text-white">≈ {money(extra.total as number)}</dd>
          </div>)}
          <div className="flex items-baseline justify-between gap-3 border-t border-white/20 pt-2">
            <dt className="text-sm font-bold text-white">Total estimate</dt>
            <dd className="shrink-0 text-lg font-bold tabular-nums text-white">≈ {money(total)}</dd>
          </div>
          {budget && left !== undefined ? <div className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-white/80">{left >= 0 ? `Left in your ${money(budget)} budget` : `Over your ${money(budget)} budget`}</dt>
            <dd className={`shrink-0 text-sm font-bold tabular-nums ${left >= 0 ? 'text-[#b9e4c9]' : 'text-[#ffc9c9]'}`}>≈ {money(Math.abs(left))}</dd>
          </div> : null}
        </dl>
        {budget ? <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/20" role="img" aria-label={`About ${Math.min(100, Math.round(total / budget * 100))}% of the ${money(budget)} budget`}>
          <span className={`block h-full ${left !== undefined && left < 0 ? 'bg-[#ffc9c9]' : 'bg-[#b9e4c9]'}`} style={{ width: `${Math.min(100, Math.round(total / budget * 100))}%` }} />
        </div> : null}
      </div>
      <p className="bg-black/15 px-4 py-2.5 text-[11px] leading-5 text-white/80 sm:px-5">
        A planning estimate from shop prices{unpriced > 0 ? ` — ${unpriced} ${automatic ? 'drink' : 'line'}${unpriced === 1 ? '' : 's'} not priced yet` : ''}{extras.some(extra => extra.total === undefined) ? '; some add-ons are priced by our team' : ''}. The cart and checkout price from the shop, and a request to our team carries products and quantities only — this estimate is never sent.
      </p>
    </section>

    {/* Everything on Review goes to the cart check: the drinks, each
        Extras-step shop product, then the services that have a shop product
        (lib/occasionServiceProducts.ts). */}
    <FinishChoice state={state} rows={[...groups.flatMap(group => group.products), ...extras.flatMap(extra => (extra.products ?? []).map(product => ({
      id: `extra-${extra.key}-${product.id}`, name: product.name, size: product.size ?? '', quantity: product.quantity,
      unit: 'bottles' as const, status: 'listed' as const, href: `/product/${encodeURIComponent(product.slug)}`, item: true }))),
    ...extras.flatMap(extra => {
      // Services (ice, coolers, servers, cocktails) as their shop products.
      const slug = serviceSlug(extra.key);
      return slug && extra.units && extra.units > 0 ? [{ id: `service-${extra.key}`, name: extra.label, size: '', quantity: extra.units,
        unit: 'bottles' as const, status: 'listed' as const, href: `/product/${slug}`, item: true }] : [];
    })]}
      onReceipt={onReceipt} headingRef={headingRef} />
  </div>;
}
