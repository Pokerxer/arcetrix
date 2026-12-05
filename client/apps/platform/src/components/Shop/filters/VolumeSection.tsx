'use client';

import * as Icon from 'react-icons/pi';
import { FilterState } from '@/types/filter.types';

interface Props {
  volumes: string[];
  sizes: string[];
  pending: FilterState;
  applied: FilterState;
  onChange: (update: Partial<FilterState>) => void;
}

/**
 * Bottle-size chips: volume labels when the catalog offers them, otherwise
 * the raw size labels (the shop offers one control for both).
 */
export default function VolumeSection({ volumes, sizes, pending, applied, onChange }: Props) {
  const renderChip = (item: string, isVolume: boolean) => {
    const appliedKey = isVolume ? 'volumeRange' : 'size';
    const otherKey = isVolume ? 'size' : 'volumeRange';
    const isAppliedSelected = applied[appliedKey] === item;
    const isPendingSelected = pending[appliedKey] === item;
    const isPendingChange = isPendingSelected !== isAppliedSelected;
    return (
      <button
        key={item}
        className={`px-4 py-2 rounded-lg border-2 text-sm font-medium transition-all relative ${
          isPendingSelected
            ? 'border-[#b20202] bg-[#b20202] text-white shadow-sm'
            : 'border-gray-200 hover:border-gray-400 text-gray-700 hover:bg-gray-50'
        }`}
        onClick={() => onChange({
          [appliedKey]: isPendingSelected ? null : item,
          [otherKey]: isPendingSelected ? pending[otherKey] : null,
        } as Partial<FilterState>)}
        aria-pressed={isPendingSelected}
        aria-label={isVolume ? `Volume ${item}` : `Size ${item}`}
      >
        {item}
        {isPendingChange && (
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-amber-500 rounded-full" aria-hidden="true" />
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-wrap gap-2">
      {volumes.length > 0
        ? volumes.map((item) => renderChip(item, true))
        : sizes.map((item) => renderChip(item, false))}
    </div>
  );
}

export const VolumeSectionIcon = <Icon.PiDrop size={20} />;
