'use client';

import React, { useRef, useState } from 'react';
import { useMarket } from '@/context/MarketContext';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { pickLanguage, type Lang } from '@/lib/market/market';
import { currencySymbol } from '@/lib/market/money';
import { saveMarketChoice } from '@/lib/market/client';
import { LANGUAGE_NAMES } from '@/i18n/messages';

interface Props {
  onClose: () => void;
  /** Rendered inline (mobile menu) instead of as a dropdown. */
  inline?: boolean;
  /** Test seam: what "save" does after cookies are written. */
  onSaved?: () => void;
}

/**
 * Amazon-style menu: Language, Currency (follows the country, read-only) and
 * Country/Region. Only live markets are offered (plus local previews, labelled).
 */
export function MarketSwitcherPanel({ onClose, inline = false, onSaved }: Props) {
  const { markets, market, lang, t } = useMarket();
  const [marketId, setMarketId] = useState(market.id);
  const chosen = markets.find((m) => m.id === marketId) || market;
  const [draftLang, setDraftLang] = useState<Lang>(lang);
  const effectiveLang = pickLanguage(draftLang, chosen);
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, !inline);

  const save = () => saveMarketChoice(chosen.id, effectiveLang, onSaved);
  const currencyLabel = `${chosen.currency} (${currencySymbol(chosen, effectiveLang)})`;

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={inline ? 'group' : 'dialog'}
      aria-modal={inline ? undefined : true}
      aria-labelledby="market-switcher-title"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
      className={inline
        ? 'space-y-4 text-sm text-gray-700'
        : 'absolute right-0 top-full mt-2 w-80 rounded-2xl border border-gray-100 bg-white p-5 text-sm text-gray-700 shadow-xl z-50 outline-none'}
    >
      <h2 id="market-switcher-title" className="text-base font-bold text-gray-900">{t('market.title')}</h2>

      <fieldset className="mt-4">
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('market.language')}</legend>
        <div className="space-y-1.5">
          {chosen.languages.map((code) => (
            <label key={code} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-gray-50">
              <input
                type="radio"
                name="market-language"
                value={code}
                checked={effectiveLang === code}
                onChange={() => setDraftLang(code)}
                className="h-4 w-4 accent-red-600"
              />
              <span lang={code}>{LANGUAGE_NAMES[code]}</span>
              <span className="text-xs uppercase text-gray-400">{code}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 border-t border-gray-100 pt-4">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('market.currency')}</p>
        <p className="font-semibold text-gray-900">{currencyLabel}</p>
        <p className="mt-1 text-xs text-gray-500">{t('market.currencyNote', { currency: chosen.currency })}</p>
      </div>

      <div className="mt-4 border-t border-gray-100 pt-4">
        <label htmlFor="market-country" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">
          {t('market.country')}
        </label>
        <p className="mb-2 text-gray-900">{t('market.shoppingIn', { country: chosen.name })}</p>
        <select
          id="market-country"
          value={chosen.id}
          onChange={(e) => setMarketId(e.target.value)}
          disabled={markets.length < 2}
          className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-gray-900 focus:border-red-500 focus:outline-none disabled:bg-gray-50"
        >
          {markets.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}{m.preview ? ` (${t('market.preview')})` : ''}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-gray-500">{t('market.countryNote', { country: chosen.name })}</p>
      </div>

      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-xl border border-gray-200 px-3 py-2 font-medium text-gray-600 hover:bg-gray-50"
        >
          {t('market.cancel')}
        </button>
        <button
          type="button"
          onClick={save}
          className="flex-1 rounded-xl bg-red-600 px-3 py-2 font-semibold text-white hover:bg-red-700"
        >
          {t('market.save')}
        </button>
      </div>
    </div>
  );
}
