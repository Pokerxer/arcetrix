import Link from 'next/link';
import BottleThumbnail from '@/components/Weddings/BottleThumbnail';
import { money, offerHref, offerIdentity, type Offer } from '@/components/Merchandising/offers';

export const corporateCollections = [
  { href: '/shop?category=wine', name: 'Reception wines', detail: 'Compare red, white and rosé for your event.' },
  { href: '/shop?category=whisky', name: 'Whisky for client gifts', detail: 'Choose bottles around your recipients’ preferences.' },
  { href: '/shop?category=champagne', name: 'Champagne & sparkling', detail: 'Find bottles for a company toast or milestone.' },
  { href: '/shop?category=non-alcoholic', name: 'Non-alcoholic choices', detail: 'Include choices that fit your team and company policy.' },
];
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7c1d1d]';

export default function CorporateShopping({ offers }: { offers: Offer[] }) {
  return <section id="shop-corporate-drinks" aria-labelledby="corporate-shopping-heading" className="scroll-mt-28 border-b border-gray-200 bg-white">
    <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8">
      <h2 id="corporate-shopping-heading" className="font-serif text-3xl text-[#351014]">Shop corporate drinks</h2>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-gray-700">Buy available bottles for your office event or build a shortlist for client gifts. For a larger order, send the team your budget, deadline and invoice requirements.</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{corporateCollections.map(item => <li key={item.href}>
        <Link href={item.href} className={`block h-full rounded-xl border border-[#dfcfb8] bg-[#fff8ec] p-5 hover:bg-[#f5e8d3] ${focus}`}><span className="font-bold text-[#351014]">{item.name}</span><span className="mt-2 block text-sm leading-6 text-gray-700">{item.detail}</span></Link>
      </li>)}</ul>
      {offers.length > 0 && <div className="mt-8"><h3 className="font-semibold">From the catalogue</h3><ul className="mt-3 grid gap-3 md:grid-cols-3">{offers.map(offer => <li key={offerIdentity(offer)}>
        <Link href={offerHref(offer)} className={`flex h-full items-center gap-3 rounded-xl border border-gray-200 p-4 hover:bg-[#fcfaf8] ${focus}`}>
          <BottleThumbnail src={offer.product.primaryImage?.url || offer.product.images?.[0]?.url} />
          <span className="min-w-0"><span className="block text-sm font-bold">{offer.product.name}</span><span className="mt-1 block text-xs text-gray-600">{offer.size.displayName || offer.size.size} · {offer.seller.tenant.name}</span><span className="mt-1 block text-sm font-bold text-[#7c1d1d]">{money(offer.price)}</span></span>
        </Link>
      </li>)}</ul><p className="mt-3 text-xs leading-6 text-gray-600">Prices are for the listed size. Available quantities and delivery charges are confirmed before payment.</p></div>}
      <nav aria-label="Corporate buying guides" className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-[#7c1d1d]">
        <Link className={`inline-flex min-h-11 items-center underline ${focus}`} href="/occasions/corporate/client-gifts">Plan client gifts</Link>
        <Link className={`inline-flex min-h-11 items-center underline ${focus}`} href="/occasions/corporate/end-of-year-events">Plan an end-of-year party</Link>
        <Link className={`inline-flex min-h-11 items-center underline ${focus}`} href="/occasions/gifting/corporate-gifts">Staff & multi-recipient gifts</Link>
      </nav>
    </div>
  </section>;
}
