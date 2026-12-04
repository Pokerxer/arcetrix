import Link from 'next/link';
import { PiSealCheckFill, PiTruckFill, PiLockKeyFill } from 'react-icons/pi';
import { ABUJA_DELIVERY_ELIGIBILITY, SAME_DAY_TRUST_LINE } from '@/lib/deliveryCopy';

// Thin reassurance row under the hero. Every claim links to the page that
// backs it; the same-day line mirrors ABUJA_DELIVERY_ELIGIBILITY.
const ITEMS = [
  { href: '/authenticity-guarantee', icon: PiSealCheckFill, label: '100% authentic drinks', title: undefined },
  { href: '/delivery', icon: PiTruckFill, label: SAME_DAY_TRUST_LINE, title: ABUJA_DELIVERY_ELIGIBILITY },
] as const;

export default function HomeTrustRow() {
  return (
    <nav aria-label="Why shop with DrinksHarbour" className="border-b border-gray-200 bg-white">
      <ul className="container mx-auto flex gap-x-6 gap-y-1 overflow-x-auto px-3 py-2 text-xs font-medium text-gray-700 [scrollbar-width:none] sm:justify-center sm:text-sm">
        {ITEMS.map(({ href, icon: Icon, label, title }) => (
          <li key={href} className="shrink-0">
            <Link href={href} title={title} className="inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap hover:text-red-700">
              <Icon aria-hidden="true" className="h-4 w-4 text-red-600" />
              {label}
            </Link>
          </li>
        ))}
        <li className="inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap">
          <PiLockKeyFill aria-hidden="true" className="h-4 w-4 text-red-600" />
          Secure checkout
        </li>
      </ul>
    </nav>
  );
}
