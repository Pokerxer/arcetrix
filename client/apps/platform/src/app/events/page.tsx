import Link from 'next/link';
import { guideMetadata } from '@/components/CommerceGuides/GuideMetadata';
import EventPlanner from '@/components/Events/EventPlanner';

const title = 'Smart Event Drinks Planner — Live Prices, Quantities & Ordering';
const description = 'Plan drinks for weddings, parties and corporate events: live marketplace bottles, real quantities, budget tracking and one-click ordering or sourcing.';
export const metadata = guideMetadata('/events', title, description);

export default function EventsPage() {
  return <article className="bg-[#fcfaf8] text-gray-900">
    <div className="border-b border-gray-200 bg-[#163a30] text-white">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-white/65"><Link href="/" className="py-2 hover:text-white">Home</Link><span aria-hidden="true">/</span><span className="text-white">Event planner</span></nav>
        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">The event procurement planner.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75 sm:text-base">Size your drinks from real marketplace bottles, watch your budget as you build, and send what we cannot stock to the sourcing team.</p>
      </div>
    </div>
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      <EventPlanner />
    </div>
  </article>;
}
