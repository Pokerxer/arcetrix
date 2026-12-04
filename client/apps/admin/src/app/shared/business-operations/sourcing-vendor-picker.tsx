'use client';

import { useId } from 'react';
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react';
import { PiCaretDown, PiCheck, PiPencilSimple, PiStorefront } from 'react-icons/pi';
import type { MarketplaceOffer, Offer, SourcingVendorOption } from './sourcing-types';
import { money } from './ui';

type VendorEntry = {
  value: string;
  size: string;
  packaging?: string;
  packSize?: number;
  cost?: number;
  warehouse?: string;
  availability: string;
  partial?: boolean;
  disabled?: boolean;
};

type VendorGroup = { id: string; name: string; entries: VendorEntry[] };

export function vendorKey(offer?: Offer) {
  return [offer?.tenantId, offer?.subProductId, offer?.sizeId, offer?.warehouseId].join(':');
}

function formatDetails(entry: VendorEntry) {
  const count = entry.packSize && entry.packSize > 1 ? `${entry.packSize} per pack` : null;
  const packaging = entry.packaging?.replace(/[_-]+/g, ' ');
  const packagingLabel = count && /^pack \d+$/i.test(packaging || '') ? null : packaging;
  return [entry.size, packagingLabel, count].filter(Boolean).join(' · ');
}

function vendorGroups(options: SourcingVendorOption[], listings: MarketplaceOffer[], quantity: number) {
  const vendors = new Map<string, VendorGroup>();
  function add(id: string, name: string, entry: VendorEntry) {
    const vendor = vendors.get(id) || { id, name, entries: [] };
    vendor.entries.push(entry);
    vendors.set(id, vendor);
  }

  const orderableSizes = new Set<string>();
  for (const option of options) {
    const quote = option.quotes[0];
    orderableSizes.add(`${quote.subProductId}:${quote.sizeId}`);
    add(quote.tenantId || option.tenantName, option.tenantName, {
      value: vendorKey(quote),
      size: option.sizeName,
      packaging: option.packagingType,
      packSize: quote.packSize,
      cost: quote.unitCost == null ? undefined : quote.unitCost / (option.unitsPerRequested || 1),
      warehouse: option.warehouseName,
      availability: `${option.allocatedQuantity} of ${quantity} available`,
      partial: option.allocatedQuantity < quantity,
    });
  }
  for (const listing of listings) {
    for (const size of listing.sizes) {
      const key = `${listing.subProductId}:${size.sizeId}`;
      if (orderableSizes.has(key)) continue;
      add(listing.tenantId, listing.tenantName, {
        value: key,
        size: size.displayName,
        packaging: size.packagingType,
        packSize: size.unitsPerPack,
        cost: size.platformCostPrice || undefined,
        availability: size.availableStock <= 0 ? 'No eligible stock' : 'Unavailable for this request',
        disabled: true,
      });
    }
  }
  return [...vendors.values()];
}

const optionClass = 'group cursor-pointer rounded-lg px-3 py-2.5 outline-none data-[focus]:bg-gray-100 data-[selected]:bg-red-50 data-[selected]:text-brand data-[disabled]:cursor-not-allowed';

function VendorOption({ vendor, entry }: { vendor: string; entry: VendorEntry }) {
  const details = formatDetails(entry);
  const cost = entry.cost == null ? undefined : money(entry.cost);
  const accessibleText = [vendor, details, cost && `${cost} platform cost per unit`, entry.warehouse, entry.availability]
    .filter(Boolean).join(', ');

  return (
    <ListboxOption value={entry.value} disabled={entry.disabled} aria-label={accessibleText}
      className={`${optionClass} grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-sm text-gray-900 data-[disabled]:text-gray-600`}>
      <span className="min-w-0 break-words self-center font-medium">{details}</span>
      <span className="flex items-start justify-end gap-2 text-right tabular-nums">
        <span>
          <span className="block font-semibold">{cost ?? '—'}</span>
          <span className="block text-xs font-normal text-gray-600">Platform cost / unit</span>
        </span>
        <PiCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-brand invisible group-data-[selected]:visible" />
      </span>
      <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className={`rounded-md px-1.5 py-0.5 font-medium ${entry.disabled ? 'bg-gray-100 text-gray-700'
          : entry.partial ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{entry.availability}</span>
        {entry.warehouse && <span className="min-w-0 break-words text-gray-600">{entry.warehouse}</span>}
      </span>
    </ListboxOption>
  );
}

export default function SourcingVendorPicker({ name, value, options, listings, quantity, selectedUnitCost, disabled, loading, onChange }: {
  name: string;
  value: string;
  options: SourcingVendorOption[];
  listings: MarketplaceOffer[];
  quantity: number;
  selectedUnitCost?: number;
  disabled: boolean;
  loading: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const vendors = vendorGroups(options, listings, quantity);
  const selectedVendor = vendors.find(vendor => vendor.entries.some(entry => entry.value === value && !entry.disabled));
  const selected = selectedVendor?.entries.find(entry => entry.value === value);
  const triggerCost = selected && (selectedUnitCost ?? selected.cost);
  const currentAllocation = value !== '' && value !== 'manual' && !selected;
  const title = selectedVendor?.name ?? (value === 'manual' ? 'Manual sourcing'
    : currentAllocation ? 'Current marketplace allocation' : 'Choose a vendor');
  const Icon = value === 'manual' ? PiPencilSimple : PiStorefront;

  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">Vendor and size</label>
      <Listbox value={value} onChange={onChange} disabled={disabled || loading}>
        <ListboxButton id={id} aria-label={`Vendor and size for ${name}`} aria-describedby={`${id}-selection`}
          className="group flex min-h-12 w-full min-w-0 items-center gap-3 rounded-lg border border-muted bg-white px-3 py-2 text-left text-sm outline-none transition-colors hover:border-gray-400 focus-visible:ring-2 focus-visible:ring-brand/30 disabled:cursor-not-allowed disabled:bg-gray-50 data-[open]:border-brand">
          <Icon aria-hidden className="size-5 shrink-0 text-gray-500" />
          <span id={`${id}-selection`} className="min-w-0 flex-1">
            <span className="block break-words font-semibold">{loading ? 'Loading vendors…' : title}</span>
            {!loading && selected && <span className="block break-words text-xs text-gray-600">{formatDetails(selected)}</span>}
          </span>
          {!loading && triggerCost != null && <span className="shrink-0 text-right text-xs font-semibold tabular-nums text-gray-800">
            {money(triggerCost)} <span className="block font-normal text-gray-600 sm:inline">/ unit</span>
          </span>}
          <PiCaretDown aria-hidden className="size-4 shrink-0 text-gray-500 transition-transform group-data-[open]:rotate-180 motion-reduce:transition-none" />
        </ListboxButton>
        <ListboxOptions anchor={{ to: 'bottom start', gap: 6, padding: 12 }} portal modal={false}
          className="z-[1000] max-h-[min(22rem,55dvh)] w-[var(--button-width)] max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white p-1.5 shadow-xl outline-none">
          {currentAllocation && <ListboxOption value={value} className={`${optionClass} text-sm font-medium`}>Current marketplace allocation</ListboxOption>}
          {vendors.map(vendor => (
            <div key={vendor.id} role="group" aria-label={vendor.name} className="border-b border-gray-100 pb-1.5 last:border-b-0">
              <div aria-hidden className="px-3 pb-1 pt-2.5 text-xs font-semibold text-gray-600">{vendor.name}</div>
              {vendor.entries.map(entry => <VendorOption key={entry.value} vendor={vendor.name} entry={entry} />)}
            </div>
          ))}
          <ListboxOption value="manual" className={`${optionClass} flex items-center gap-2 text-sm font-medium text-gray-800`}>
            <PiPencilSimple aria-hidden className="size-4 shrink-0 text-gray-500" />
            <span className="flex-1">Manual sourcing</span>
            <PiCheck aria-hidden className="size-4 text-brand invisible group-data-[selected]:visible" />
          </ListboxOption>
        </ListboxOptions>
      </Listbox>
      {loading ? <span role="status" className="sr-only">Loading vendors…</span>
        : !options.length && value !== 'manual' && <p className="text-xs text-gray-600">
          {vendors.length ? 'No vendor offer can fulfil this line as requested.' : 'No marketplace vendors found for this product.'}
        </p>}
    </div>
  );
}
