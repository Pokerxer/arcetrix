'use client';
import Link from 'next/link';
import { budgetTracker, linesSubtotal, type EventLine } from '@/lib/eventOffers';
import { useAuth } from '@/context/AuthContext';
import type { EventStageProps } from '../stageProps';

type Props = EventStageProps & {
  lines: EventLine[]; subtotal: number; budget: ReturnType<typeof budgetTracker>;
  onAddToCart: () => void; onStage: () => void; cartFeedback: string; onRestart: () => void;
};

export default function EventDoneStage({ state, lines, subtotal, budget, onAddToCart, onStage, cartFeedback, onRestart }: Props) {
  const { isAuthenticated, user } = useAuth();
  const priced = lines.filter(line => line.offer && line.quantity > 0);
  const spec = lines.filter(line => !line.offer && line.quantity > 0);
  const canSource = isAuthenticated && ['customer', 'admin', 'super_admin'].includes(user?.role ?? '');
  return <div className="space-y-5">
    <div>
      <h3 className="text-xl font-bold text-gray-950">Your plan is ready.</h3>
      <p className="mt-2 text-sm leading-6 text-gray-600">{priced.length} priced lines · beverage subtotal ₦{subtotal.toLocaleString('en-NG')}{spec.length ? ` · ${spec.length} sourcing request${spec.length === 1 ? '' : 's'}` : ''}{budget.budget !== null ? (budget.status === 'over' ? ` · over budget` : ` · ₦${(budget.remaining ?? 0).toLocaleString('en-NG')} left`) : ''}</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <button type="button" onClick={onAddToCart} className="min-h-12 rounded-full bg-[#163a30] px-6 py-3 text-sm font-bold text-white hover:bg-[#0f291f]">Add priced lines to cart</button>
      <button type="button" onClick={onStage} className="min-h-12 rounded-full border border-[#163a30] px-6 py-3 text-sm font-bold text-[#163a30] hover:bg-[#163a30]/5">{canSource ? 'Send plan to the sourcing team' : 'Sign in to send for sourcing & quotation'}</button>
    </div>
    {!canSource && <p className="text-xs leading-5 text-gray-500"><Link href="/login" className="font-semibold text-[#7c1d1d] underline">Sign in</Link> to stage this plan for the sourcing team, formal quotation and multi-event management.</p>}
    {cartFeedback && <p role="status" className="rounded-xl bg-[#fff8ec] px-4 py-3 text-sm leading-6 text-gray-800">{cartFeedback} <Link href="/cart" className="font-semibold text-[#7c1d1d] underline">Open your cart</Link></p>}
    <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 text-xs leading-6 text-gray-600">
      <p className="font-bold text-gray-950">What happens next</p>
      <p className="mt-1.5">Cart lines check out like any marketplace order. Sourcing lines go to the business team, who confirm availability and reply with a quotation — alcoholic bottles are for adults aged 18 and over.</p>
    </div>
    <button type="button" onClick={onRestart} className="min-h-11 text-sm font-semibold text-[#163a30] underline">Plan another event</button>
  </div>;
}
