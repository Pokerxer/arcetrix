'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PiArrowRightBold, PiCheckCircleBold, PiHeadsetBold, PiShoppingCartSimpleBold, PiSpinnerGapBold, PiWarningCircleBold } from 'react-icons/pi';
import OccasionRequestForm from '@/components/Occasions/OccasionRequestForm';
import { BLOCK_REASON_TEXT, type CartBlocked, type CartSourceRow } from '@/lib/occasionCartLines';
import { validateBottleList, type BottleListItem } from '@/lib/weddingBottleList';
import { toGroupPreferences } from '@/lib/occasionCategories';
import type { OccasionId } from '@/lib/occasionBrief';
import type { OccasionReceipt } from '@/lib/occasionRequest';
import { wizardDraftPatch } from '@/lib/wizardBrief';
import { unitText } from '@/lib/wizardReview';
import type { WizardState } from '@/lib/wizardState';
import { visibleSizeLabel } from '@/lib/visibleSizeLabel';
import { useOccasionCart } from '../useOccasionCart';

type Choice = 'cart' | 'agent';
type Props = { state: WizardState; rows: CartSourceRow[]; onReceipt: (receipt: OccasionReceipt) => void; headingRef: React.Ref<HTMLHeadingElement> };

const option = 'flex min-h-[44px] w-full items-start gap-3 rounded-2xl border-2 p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7c1d1d]';

function blockedText(entry: CartBlocked) {
  return entry.reason === 'short-stock' && entry.available !== undefined
    ? `Only ${entry.available.toLocaleString('en-NG')} in stock — our team will source the full ${entry.quantity.toLocaleString('en-NG')}`
    : BLOCK_REASON_TEXT[entry.reason];
}

/** The review step's ending (3 Dec 2026): two explicit ways to finish.
 * 1. Add to cart and pay — every row with a buyable shop listing goes into the
 *    real storefront cart (identity + quantity; the cart and checkout price
 *    it). Rows that cannot (not in the shop, brand not chosen, carton of
 *    unknown size, out of / short of stock) are listed with the reason, and
 *    can go to our team in a request that carries only those rows.
 * 2. Send to an agent — the existing request (sign-in) for the whole list: a
 *    person sources what we do not stock and replies with the total. */
export default function FinishChoice({ state, rows, onReceipt, headingRef }: Props) {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const cart = useOccasionCart(rows, choice === 'cart');
  const status = useRef<HTMLParagraphElement>(null);
  const checking = cart.status === 'checking';
  const remainingIds = new Set(cart.blocked.map(entry => entry.rowId ?? entry.id));
  const remainingItems: BottleListItem[] = state.items.filter(item => remainingIds.has(item.id));
  const lineCount = rows.filter(row => row.quantity > 0).length;

  function addToCart() {
    const count = cart.addAll();
    if (!count) return;
    if (!cart.blocked.length) { router.push('/cart'); return; }
    setAdded(count);
    requestAnimationFrame(() => status.current?.focus());
  }

  const form = (items: BottleListItem[]) => <OccasionRequestForm
    occasion={(state.occasion || 'weddings') as OccasionId}
    fixedOccasion
    preferences={toGroupPreferences(state.categories)}
    items={items}
    detailsError={validateBottleList(items)}
    headingRef={headingRef}
    onReceipt={onReceipt}
    draftKey="general"
    draftSignature={JSON.stringify(wizardDraftPatch(state))}
    sectionId="wizard-request-form" />;

  return <section aria-labelledby="review-finish" className="space-y-3">
    <div>
      <h4 id="review-finish" className="text-base font-bold text-gray-950">How would you like to finish?</h4>
      <p className="mt-1 text-sm leading-6 text-gray-600">Pay for what the shop has now, or let a person on our team handle the whole list.</p>
    </div>

    <div role="radiogroup" aria-labelledby="review-finish" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <button type="button" role="radio" aria-checked={choice === 'cart'} onClick={() => setChoice('cart')}
        className={`${option} ${choice === 'cart' ? 'border-[#163a30] bg-[#163a30]/5' : 'border-gray-200 bg-white hover:border-[#163a30]/50'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#163a30] text-white" aria-hidden="true"><PiShoppingCartSimpleBold className="h-5 w-5" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-gray-950">Add to cart and pay now</span>
          <span className="mt-0.5 block text-xs leading-5 text-gray-600">
            {choice !== 'cart' ? 'Everything on your list that the shop has in stock goes into your cart; you pay at checkout.'
              : checking ? `Checking stock for ${lineCount} line${lineCount === 1 ? '' : 's'}…`
                : `${cart.rowsInCart} of ${lineCount} line${lineCount === 1 ? '' : 's'} can go in your cart today. The cart shows the shop’s current prices.`}
          </span>
        </span>
      </button>
      <button type="button" role="radio" aria-checked={choice === 'agent'} onClick={() => setChoice('agent')}
        className={`${option} ${choice === 'agent' ? 'border-[#7c1d1d] bg-[#fff8ec]' : 'border-gray-200 bg-white hover:border-[#7c1d1d]/50'}`}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7c1d1d] text-white" aria-hidden="true"><PiHeadsetBold className="h-5 w-5" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-gray-950">Send the list to an agent</span>
          <span className="mt-0.5 block text-xs leading-5 text-gray-600">A person on our team sources anything we don’t stock and comes back to you with the total price before you pay.</span>
        </span>
      </button>
    </div>

    {choice === 'cart' && <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      {checking ? <p className="flex items-center gap-2 px-4 py-4 text-sm text-gray-600 sm:px-5" role="status"><PiSpinnerGapBold className="h-4 w-4 animate-spin" aria-hidden="true" /><span className="text-sm">Checking each product’s stock in the shop…</span></p> : <>
        {cart.lines.length > 0 && <div className="px-4 py-3 sm:px-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#163a30]">Goes in your cart · {cart.lines.length}</p>
          <ul className="mt-2 space-y-1.5">
            {cart.lines.map(line => <li key={line.id} className="flex items-start justify-between gap-3">
              <span className="min-w-0 text-sm leading-5 text-gray-800">{line.name}{visibleSizeLabel(line.size.displayName, line.size.size) && <span className="text-xs text-gray-500"> · {visibleSizeLabel(line.size.displayName, line.size.size)}</span>}</span>
              <span className="shrink-0 text-sm font-bold tabular-nums text-gray-950">× {line.quantity.toLocaleString('en-NG')}</span>
            </li>)}
          </ul>
        </div>}
        {cart.blocked.length > 0 && <div className="border-t border-gray-100 bg-[#fff8ec]/60 px-4 py-3 sm:px-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7c1d1d]"><PiWarningCircleBold className="h-3.5 w-3.5" aria-hidden="true" /><span className="text-[11px]">Can’t go in the cart · {cart.blocked.length}</span></p>
          <ul className="mt-2 space-y-2">
            {cart.blocked.map(entry => <li key={entry.id} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-sm leading-5 text-gray-800">{entry.name}</span>
                <span className="block text-xs leading-5 text-gray-600">{blockedText(entry)}</span>
              </span>
              <span className="shrink-0 text-sm font-bold tabular-nums text-gray-950">{entry.item ? `${entry.quantity.toLocaleString('en-NG')} item${entry.quantity === 1 ? '' : 's'}` : unitText(entry.quantity, entry.unit)}</span>
            </li>)}
          </ul>
          <p className="mt-2 text-xs leading-5 text-gray-600">You can send these to our team after adding the rest — they source them and reply with the price.{cart.blocked.some(entry => entry.reason === 'brand-to-choose') ? ' To buy a “brand not chosen” line now, pick its brands on the Drinks step.' : ''}</p>
        </div>}
        <div className="border-t border-gray-100 px-4 py-3 sm:px-5">
          {added === null ? <>
            <button type="button" onClick={addToCart} disabled={!cart.lines.length}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#163a30] px-5 py-3 text-sm font-bold text-white hover:bg-[#0f291f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163a30] disabled:cursor-not-allowed disabled:opacity-50">
              <PiShoppingCartSimpleBold className="h-4 w-4" aria-hidden="true" />
              <span className="text-sm">{cart.lines.length ? `Add ${cart.lines.length} line${cart.lines.length === 1 ? '' : 's'} to cart${cart.blocked.length ? '' : ' and check out'}` : 'Nothing on this list is in stock yet'}</span>
            </button>
            <p className="mt-2 text-xs leading-5 text-gray-500">Prices, stock and delivery are confirmed in the cart and at checkout — this plan’s estimate is not used.</p>
          </> : <div className="space-y-3">
            <p ref={status} tabIndex={-1} role="status" className="flex items-start gap-2 text-sm font-semibold leading-6 text-[#163a30] focus:outline-none">
              <PiCheckCircleBold className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" /><span className="text-sm">{added} line{added === 1 ? ' is' : 's are'} in your cart.</span>
            </p>
            <Link href="/cart" className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#163a30] px-5 py-3 text-sm font-bold text-white hover:bg-[#0f291f] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#163a30]">
              <span className="text-sm">Go to cart and pay</span><PiArrowRightBold className="h-4 w-4" aria-hidden="true" />
            </Link>
            <p className="text-xs leading-5 text-gray-600">Still need the {cart.blocked.length} line{cart.blocked.length === 1 ? '' : 's'} above? Send {cart.blocked.length === 1 ? 'it' : 'them'} to our team below — a person sources {cart.blocked.length === 1 ? 'it' : 'them'} and replies with the price. Your cart is separate and stays as it is.</p>
          </div>}
        </div>
      </>}
    </div>}
    {choice === 'cart' && added !== null && remainingItems.length > 0 && form(remainingItems)}

    {/* Nothing in the shop can take this list today: the Add button is
        permanently disabled, so the agent form is offered right here instead
        of dead-ending on "send these after adding the rest". */}
    {choice === 'cart' && added === null && !checking && cart.lines.length === 0 && cart.blocked.length > 0 && <>
      <div className="rounded-2xl bg-[#fff8ec] px-4 py-3 sm:px-5">
        <p className="text-sm font-bold text-gray-950">Send this list to our team instead.</p>
        <p className="mt-1 text-xs leading-5 text-gray-700">Nothing on it is buyable in the shop right now. A person on our team sources the bottles — including the ones the shop is out of or the brands not chosen yet — and replies with the total price before you pay anything.</p>
      </div>
      {form(state.items)}
    </>}

    {choice === 'agent' && <>
      <div className="rounded-2xl bg-[#fff8ec] px-4 py-3 sm:px-5">
        <p className="text-sm font-bold text-gray-950">How it works</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-5 text-gray-700">
          <li className="text-xs">Our team receives your whole list — every line, the guests, date and add-ons.</li>
          <li className="text-xs">A person sources anything the shop doesn’t have, or has too little of.</li>
          <li className="text-xs">They come back with the final total price. You pay only once you agree — nothing is charged or reserved now.</li>
        </ul>
        <p className="mt-2 text-xs leading-5 text-gray-600">You’ll need to sign in so the replies are saved under Chat in your profile.</p>
      </div>
      {form(state.items)}
    </>}
  </section>;
}
