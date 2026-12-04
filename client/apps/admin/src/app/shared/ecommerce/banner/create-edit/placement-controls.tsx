'use client';

import { useId } from 'react';
import { PiMapPinBold } from 'react-icons/pi';
import cn from '@core/utils/class-names';
import {
  BANNER_CONTENT_POSITION_OPTIONS,
  BANNER_PLACEMENT_OPTIONS,
  BANNER_PRIORITY_OPTIONS,
  type BannerFormData,
} from '@/types/banner.types';
import { CollapsibleSection } from './form-fields';
import { PlacementThumb } from './placement';

const SLOT_LOCATION: Record<BannerFormData['placement'], string> = {
  home_hero: 'Homepage carousel',
  home_secondary: 'Homepage promotions',
  shop: 'Shop hero when no category or brand artwork is set',
  category_top: 'Above category and subcategory items',
  product_page: 'Above product details',
  checkout: 'Inside checkout',
  sidebar: 'Beside blog articles',
  footer: 'Above the storefront footer',
  popup: 'Overlay on the storefront',
  header: 'Storefront announcement bar',
};

interface PlacementControlsProps {
  formData: BannerFormData;
  set: <K extends keyof BannerFormData>(field: K, value: BannerFormData[K]) => void;
}

export function PlacementControls({ formData, set }: PlacementControlsProps) {
  const id = useId();

  return (
    <CollapsibleSection
      icon={<PiMapPinBold className="size-5 text-red-700" />}
      iconBg="bg-red-50"
      title="Placement and display order"
      subtitle="Choose the storefront slot and when this banner appears in it"
    >
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-gray-900">Storefront placement</legend>
        <div className="grid grid-cols-2 gap-2 @lg:grid-cols-3">
          {BANNER_PLACEMENT_OPTIONS.map(({ value, label }) => {
            const selected = formData.placement === value;
            return (
              <label key={value} className={cn(
                'relative flex min-w-0 cursor-pointer flex-col rounded-xl border px-3 py-2.5 focus-within:ring-2 focus-within:ring-brand/35',
                selected ? 'border-brand/50 bg-red-50/60' : 'border-gray-200 bg-white hover:border-gray-400'
              )}>
                <input type="radio" name={`${id}-placement`} value={value} checked={selected}
                  onChange={() => set('placement', value)} className="sr-only"
                  aria-label={label} aria-describedby={`${id}-${value}`} />
                <PlacementThumb placement={value} selected={selected} />
                <span className="text-sm font-semibold text-gray-900">{label}</span>
                <span id={`${id}-${value}`} className="mt-0.5 text-xs text-gray-600">{SLOT_LOCATION[value]}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-5 grid gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-gray-900">
          Display order
          <input type="number" min={0} step={1} inputMode="numeric" required
            value={Number.isFinite(formData.displayOrder) ? formData.displayOrder : ''}
            onChange={event => set('displayOrder', event.currentTarget.valueAsNumber)}
            aria-describedby={`${id}-order`}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-gray-200 bg-white px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" />
          <span id={`${id}-order`} className="mt-1.5 block text-xs text-gray-600">Lower numbers appear first in this slot.</span>
        </label>
        <label className="block text-sm font-medium text-gray-900">
          Priority
          <select value={formData.priority}
            onChange={event => set('priority', event.currentTarget.value as BannerFormData['priority'])}
            aria-describedby={`${id}-priority`}
            className="mt-1.5 min-h-10 w-full rounded-lg border border-gray-200 bg-white px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            {BANNER_PRIORITY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <span id={`${id}-priority`} className="mt-1.5 block text-xs text-gray-600">Higher priority breaks ties at the same display order.</span>
        </label>
      </div>
    </CollapsibleSection>
  );
}

export function ContentPositionControl({ formData, set }: PlacementControlsProps) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium text-gray-900">Content position</legend>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        {BANNER_CONTENT_POSITION_OPTIONS.map(({ value, label }) => {
          const selected = formData.contentPosition === value;
          return (
            <label key={value} className={cn(
              'flex min-h-10 cursor-pointer items-center justify-center rounded-md border p-1 text-center text-xs focus-within:ring-2 focus-within:ring-brand/35',
              selected ? 'border-brand/50 bg-red-50 font-semibold text-red-800' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
            )}>
              <input type="radio" name={`${id}-content-position`} value={value} checked={selected}
                onChange={() => set('contentPosition', value)} className="sr-only" />
              {label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
