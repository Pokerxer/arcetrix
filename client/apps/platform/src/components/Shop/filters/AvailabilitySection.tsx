'use client';

import { useState } from 'react';
import * as Icon from 'react-icons/pi';
import { useOptionalShoppingLocation } from '@/context/ShoppingLocationContext';
import ShoppingLocationDialog from '@/components/ShoppingLocation/ShoppingLocationDialog';

interface Props {
  /** Pending in-stock-only state (true = hide out-of-stock). */
  inStockOnly: boolean;
  onToggleInStock: () => void;
  /** Applied sort option — 'nearest' is the delivery-aware ordering. */
  sortOption: string;
  onToggleNearest: () => void;
}

/**
 * Availability group (audit item 8, primary position): the in-stock toggle and
 * the delivery destination state. Delivery is state-based — it reads the
 * shopping-location context (destination) rather than any DB facet; with a
 * destination set it offers the nearest-sellers ordering, without one it
 * offers the location picker.
 */
export default function AvailabilitySection({
  inStockOnly, onToggleInStock, sortOption, onToggleNearest,
}: Props) {
  const location = useOptionalShoppingLocation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const nearest = sortOption === 'nearest';

  return (
    <div className="space-y-3 px-1 pb-2">
      {/* In stock */}
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-gray-50">
        <span className="flex items-center gap-3">
          <Icon.PiPackage size={18} className="text-gray-600" aria-hidden="true" />
          <span className="text-sm font-medium text-gray-700">In stock only</span>
        </span>
        <span className="relative">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={onToggleInStock}
            className="sr-only peer"
          />
          <span
            aria-hidden="true"
            className={`block h-6 w-11 rounded-full transition-colors ${inStockOnly ? 'bg-[#b20202]' : 'bg-gray-200'} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#b20202]`}
          >
            <span
              className={`absolute top-[2px] ${inStockOnly ? 'left-[22px]' : 'left-[2px]'} h-5 w-5 rounded-full bg-white shadow-md transition-all`}
            />
          </span>
        </span>
      </label>

      {/* Delivery availability — destination context */}
      <div className="rounded-lg border border-gray-100 bg-gray-50/60 px-2 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <Icon.PiMapPin size={18} className="shrink-0 text-[#b20202]" aria-hidden="true" />
            <span className="min-w-0 text-sm text-gray-700">
              {location ? (
                <>
                  <span className="block text-[10px] uppercase tracking-wider font-semibold text-gray-400">
                    {location.source === 'current' ? 'Shopping near' : 'Delivering to'}
                  </span>
                  <span className="block truncate font-medium">{location.label}</span>
                </>
              ) : (
                <span className="font-medium">No delivery location yet</span>
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            aria-haspopup="dialog"
            className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:border-[#b20202] hover:text-[#b20202] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]"
          >
            {location ? 'Change' : 'Set'}
          </button>
        </div>
        {location && (
          <label className="mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-lg px-1 py-1.5 transition-colors hover:bg-white">
            <span className="text-xs text-gray-600">Sellers near me first</span>
            <span className="relative">
              <input
                type="checkbox"
                checked={nearest}
                onChange={onToggleNearest}
                className="sr-only peer"
              />
              <span
                aria-hidden="true"
                className={`block h-5 w-9 rounded-full transition-colors ${nearest ? 'bg-[#b20202]' : 'bg-gray-200'} peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#b20202]`}
              >
                <span
                  className={`absolute top-[2px] ${nearest ? 'left-[18px]' : 'left-[2px]'} h-4 w-4 rounded-full bg-white shadow-md transition-all`}
                />
              </span>
            </span>
          </label>
        )}
      </div>

      {dialogOpen && <ShoppingLocationDialog onClose={() => setDialogOpen(false)} />}
    </div>
  );
}
