'use client';
import { useEffect, useRef, useState } from 'react';

type Props = {
  value: number;
  /** Largest allowed quantity (e.g. stock); unbounded when omitted. */
  max?: number;
  label: string;
  className?: string;
  onCommit: (units: number) => void;
};

/** A typeable quantity between the − / + buttons. Typing keeps a local draft;
 * it is committed (whole number, clamped to 0…max) on Enter or blur, so the
 * plan is not recomputed on every keystroke. Escape restores the value. */
export default function QuantityInput({ value, max, label, className = '', onCommit }: Props) {
  const [draft, setDraft] = useState(String(value));
  /** Set by Escape so the blur that follows does not commit the draft. */
  const cancelled = useRef(false);
  useEffect(() => { setDraft(String(value)); }, [value]);

  const commit = () => {
    if (cancelled.current) { cancelled.current = false; setDraft(String(value)); return; }
    const parsed = Number.parseInt(draft.replace(/[^\d]/g, ''), 10);
    if (!Number.isFinite(parsed)) { setDraft(String(value)); return; }
    const units = Math.max(0, max !== undefined ? Math.min(max, parsed) : parsed);
    setDraft(String(units));
    if (units !== value) onCommit(units);
  };

  return <input type="text" inputMode="numeric" pattern="[0-9]*" aria-label={label} value={draft}
    onChange={event => setDraft(event.target.value.replace(/[^\d]/g, '').slice(0, 6))}
    onFocus={event => event.target.select()}
    onBlur={commit}
    onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
      if (event.key === 'Escape') { cancelled.current = true; event.currentTarget.blur(); }
    }}
    className={`min-h-[44px] w-16 rounded-lg border border-transparent bg-transparent text-center font-bold tabular-nums text-gray-950 hover:border-gray-200 focus:border-[#7c1d1d] focus:bg-white focus:outline-none ${className}`} />;
}
