'use client';

import React, { useEffect, useState } from 'react';
import { PiTruck } from 'react-icons/pi';
import { useOptionalShoppingLocation } from '@/context/ShoppingLocationContext';
import { sameDayDeliveryOpen, tasteTags } from './card-extras';

/** Up to two flavour notes from the product's flavorProfile, as small tags. */
export function TasteTags({ flavorProfile, className = '' }: { flavorProfile?: unknown; className?: string }) {
  const tags = tasteTags(flavorProfile);
  if (tags.length === 0) return null;
  return (
    <ul aria-label="Taste" className={`flex flex-wrap gap-1 ${className}`}>
      {tags.map((tag) => (
        <li key={tag} className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-700">
          {tag}
        </li>
      ))}
    </ul>
  );
}

/**
 * "Order by noon for same-day in Abuja". Rendered only after mount because it
 * depends on the clock and the shopper's chosen location, which the server
 * render cannot know.
 */
export function SameDayHint({ inStock, className = '' }: { inStock: boolean; className?: string }) {
  const location = useOptionalShoppingLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(sameDayDeliveryOpen({ now: new Date(), inStock, location }));
  }, [inStock, location]);
  if (!open) return null;
  return (
    <p className={`flex items-start gap-1 text-[10px] font-medium leading-tight text-green-700 sm:text-[11px] ${className}`}>
      <PiTruck aria-hidden="true" className="mt-px shrink-0" size={13} />
      Order by noon for same-day in Abuja
    </p>
  );
}
