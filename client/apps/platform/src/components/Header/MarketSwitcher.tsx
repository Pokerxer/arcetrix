'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as Icon from 'react-icons/pi';
import { useMarket } from '@/context/MarketContext';
import { MarketSwitcherPanel } from './MarketSwitcherPanel';

/**
 * Header trigger ("EN · GBP"). Renders nothing while the international flag is off,
 * so the Nigerian header is unchanged.
 */
export function MarketSwitcher({ dark = false }: { dark?: boolean }) {
  const { enabled, lang, market, t } = useMarket();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  if (!enabled) return null;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('market.open')}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors ${
          dark ? 'text-white/80 hover:bg-white/10 hover:text-white' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
        }`}
      >
        <Icon.PiGlobe size={18} aria-hidden="true" />
        <span className="uppercase">{lang}</span>
        <span aria-hidden="true" className="opacity-40">·</span>
        <span>{market.currency}</span>
        <Icon.PiCaretDown size={12} aria-hidden="true" />
      </button>
      {open && <MarketSwitcherPanel onClose={() => setOpen(false)} />}
    </div>
  );
}
