'use client';
import {PiStorefront} from 'react-icons/pi';
import SellerProximity from '@/components/ShoppingLocation/SellerProximity';
import {purchaseLimits} from './purchase-quantity';
import type {PurchaseSize} from './purchase-quantity';
interface Seller {
  _id:string; tenant:{name:string;city?:string;country?:string;logo?:{url?:string}};
  distanceKm?:number|null; sizes?:PurchaseSize[];
}
/**
 * Compact seller switcher (audit item 6) — "Sold by <name>" plus inline pills
 * instead of the sprawling seller-card grid, so the seller choice stops
 * competing with the primary purchase action. Distance/proximity details stay
 * for the selected seller only.
 */
export default function SellerChoices({sellers,selectedId,nearestId,locationOrder,onSelect}:{
  sellers:Seller[];selectedId?:string;nearestId?:string;locationOrder:boolean;onSelect:(id:string)=>void;
}) {
  if(!sellers.length) return <p role="status" className="rounded-xl bg-zinc-50 p-4 text-sm text-zinc-600">No seller is currently offering this drink.</p>;
  const selected = sellers.find(seller => seller._id === selectedId) ?? sellers[0];
  return <section aria-label="Choose your seller" className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3">
    <div className="flex flex-wrap items-center gap-2">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold"><PiStorefront aria-hidden size={16}/>Sold by</h3>
      {sellers.map(seller=>{
        const active = seller._id === selected._id;
        const available = seller.sizes?.some(size=>purchaseLimits(size).canBuy);
        return <button key={seller._id} type="button" aria-pressed={active} onClick={()=>onSelect(seller._id)}
          title={[seller.tenant.city,seller.tenant.country].filter(Boolean).join(', ') || undefined}
          className={`min-w-0 max-w-full truncate rounded-full border bg-white px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:ring-[#b20202] ${active?'border-[#b20202] font-semibold text-[#b20202]':'border-zinc-200 text-zinc-700 hover:border-zinc-400'}`}>
          {seller.tenant.name}
          {!available&&<span className="ml-1 whitespace-nowrap text-xs text-red-700">(unavailable)</span>}
        </button>;
      })}
    </div>
    {(locationOrder || selected.tenant.city) && <p className="mt-2 text-xs text-zinc-500">
      {[selected.tenant.city,selected.tenant.country].filter(Boolean).join(', ')}
    </p>}
    {locationOrder && <SellerProximity distanceKm={selected.distanceKm??null} nearest={nearestId===selected._id}/>}
  </section>;
}
