'use client';

import * as Icon from 'react-icons/pi';

interface HeaderProps {
  activeFiltersCount: number;
  pendingFiltersCount: number;
  hasPendingChanges: boolean;
  onClearAll: () => void;
  onClose: () => void;
}

interface FooterProps {
  pendingFiltersCount: number;
  hasPendingChanges: boolean;
  onClearAll: () => void;
  onApply: () => void;
}

/** Sticky drawer header: counts, clear-all and close. */
export function SidebarHeader({
  activeFiltersCount, pendingFiltersCount, hasPendingChanges, onClearAll, onClose,
}: HeaderProps) {
  return (
    <div className="flex shrink-0 items-center justify-between px-6 py-4 border-b border-gray-200 sticky top-0 bg-white z-10">
      <div className="flex items-center gap-3">
        <Icon.PiFadersHorizontal size={24} className="text-[#b20202]" />
        <div>
          <h2 className="text-xl font-bold">Filters</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {activeFiltersCount} active, {pendingFiltersCount} pending
          </p>
        </div>
        {pendingFiltersCount > 0 && (
          <span className="px-2.5 py-0.5 bg-[#b20202] text-white text-sm font-medium rounded-full">
            {pendingFiltersCount}
          </span>
        )}
        {hasPendingChanges && (
          <span className="px-2 py-0.5 bg-amber-500 text-white text-xs font-medium rounded-full">
            Pending
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {pendingFiltersCount > 0 && (
          <button
            onClick={onClearAll}
            className="px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            Clear All
          </button>
        )}
        <button
          onClick={onClose}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          aria-label="Close filters"
        >
          <Icon.PiX size={20} />
        </button>
      </div>
    </div>
  );
}

/** Sticky drawer footer: Clear + Apply. */
export function SidebarFooter({ pendingFiltersCount, hasPendingChanges, onClearAll, onApply }: FooterProps) {
  return (
    <div className="shrink-0 p-4 border-t border-gray-200 bg-gray-50">
      <div className="flex gap-3">
        <button
          onClick={onClearAll}
          disabled={pendingFiltersCount === 0}
          className={`flex-1 py-3 px-4 font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${
            pendingFiltersCount > 0
              ? 'border border-gray-300 text-gray-700 hover:bg-gray-100'
              : 'border border-gray-200 text-gray-400 cursor-not-allowed'
          }`}
        >
          <Icon.PiArrowCounterClockwise size={18} />
          Clear
        </button>
        <button
          onClick={onApply}
          disabled={!hasPendingChanges}
          className={`flex-1 py-3 px-4 font-medium rounded-lg transition-colors flex items-center justify-center gap-2 ${
            hasPendingChanges
              ? 'bg-[#b20202] hover:bg-[#8a0101] text-white'
              : 'bg-gray-300 text-gray-500 cursor-not-allowed'
          }`}
        >
          <Icon.PiCheck size={18} />
          Apply Filters
          {pendingFiltersCount > 0 && (
            <span className="px-2 py-0.5 bg-white/20 rounded-full text-sm">
              {pendingFiltersCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
