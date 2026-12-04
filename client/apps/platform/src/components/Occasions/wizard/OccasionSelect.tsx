'use client';
import { useEffect, useRef, useState } from 'react';
import { PiCaretDownBold, PiCheckBold } from 'react-icons/pi';
import { EXTENDED_OCCASION_LABELS, OCCASION_LABELS, occasionLabel } from '@/lib/occasionBrief';

type OccasionOption = { id: string; label: string; group: string };

const GROUPS: { title: string; ids: string[] }[] = [
  { title: 'Guided occasions', ids: Object.keys(OCCASION_LABELS) },
  { title: 'More celebrations', ids: Object.keys(EXTENDED_OCCASION_LABELS).filter(id => !(id in OCCASION_LABELS)) },
];

const OPTIONS: OccasionOption[] = GROUPS.flatMap(group => group.ids.map(id => ({ id, label: EXTENDED_OCCASION_LABELS[id as keyof typeof EXTENDED_OCCASION_LABELS], group: group.title })));

/**
 * Brand-styled occasion picker for both wizards: a trigger styled like the
 * other fields, a grouped dropdown panel with per-occasion icons and check
 * marks, full keyboard support (arrows, Enter, Escape) and outside-click
 * close. A hidden input carries the id/value for anchors and tests.
 */
export default function OccasionSelect({ id, value, onChange, invalid }: {
  id: string;
  value: string;
  onChange: (id: string) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  function select(option: OccasionOption) {
    onChange(option.id);
    setOpen(false);
    setActiveIndex(-1);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') { setOpen(false); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open && activeIndex >= 0) select(OPTIONS[activeIndex]);
      else setOpen(current => !current);
      return;
    }
    if (!open) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(index => Math.min(OPTIONS.length - 1, (index < 0 ? -1 : index) + 1)); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(index => Math.max(0, (index < 0 ? OPTIONS.length : index) - 1)); }
  }

  const selectedIndex = OPTIONS.findIndex(option => option.id === value);

  return <span ref={rootRef} className="relative block" data-occasion-select>
    <input type="hidden" id={id} value={value} readOnly />
    <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(current => !current)} onKeyDown={onKeyDown}
      className={`flex min-h-[44px] w-full items-center justify-between gap-3 rounded-lg border bg-white px-3 py-2.5 text-left text-[16px] sm:text-sm ${invalid ? 'border-red-300' : 'border-gray-300 hover:border-[#7c1d1d]/50'} focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/15`}>
      <span className="flex min-w-0 items-center gap-2.5">
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${value ? 'bg-[#7c1d1d]/10 text-[#7c1d1d]' : 'bg-gray-100 text-gray-400'}`} aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Z" /><path d="M7 7H5a2 2 0 0 0 0 4h2m10-4h2a2 2 0 0 1 0 4h-2" /></svg>
        </span>
        <span className={`truncate font-semibold ${value ? 'text-gray-900' : 'font-normal text-gray-400'}`}>{value ? occasionLabel(value) : 'Choose an occasion'}</span>
      </span>
      <PiCaretDownBold aria-hidden="true" className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <ul role="listbox" aria-label="Occasions" className="absolute z-40 mt-2 max-h-80 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white p-2 shadow-[0_16px_40px_-12px_rgba(53,16,20,0.25)]">
      {GROUPS.map(group => <li key={group.title} role="presentation">
        <p className="px-2 pb-1.5 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7c1d1d]">{group.title}</p>
        <ul role="presentation">
          {OPTIONS.filter(option => option.group === group.title).map(option => {
            const selected = option.id === value;
            const active = OPTIONS.indexOf(option) === activeIndex;
            return <li key={option.id} role="option" aria-selected={selected} data-occasion-option={option.id}
              onMouseEnter={() => setActiveIndex(OPTIONS.indexOf(option))}
              onClick={() => select(option)}
              className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm ${selected ? 'bg-[#fff8ec] font-semibold text-[#7c1d1d]' : active ? 'bg-gray-50 text-gray-900' : 'text-gray-700'}`}>
              <span className="truncate">{option.label}</span>
              {selected && <PiCheckBold aria-hidden="true" className="h-4 w-4 shrink-0 text-[#7c1d1d]" />}
            </li>;
          })}
        </ul>
      </li>)}
    </ul>}
  </span>;
}

export const OCCASION_SELECT_OPTION_COUNT = OPTIONS.length;
export const occasionSelectIndexFor = (id: string) => OPTIONS.findIndex(option => option.id === id);
