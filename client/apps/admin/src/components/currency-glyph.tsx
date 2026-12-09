'use client';

import cn from '@core/utils/class-names';
import { getCurrencySymbol, symbolFor } from '@/lib/currency';

/**
 * Drop-in replacement for a fixed currency icon (e.g. `PiCurrencyNgn`): renders
 * the tenant's currency symbol — or `code`'s — as text, sized by the same
 * `h-* w-*` classes an icon would take. Multi-letter symbols (GH₵, KSh, AED)
 * shrink and widen so they still fit beside inputs and labels.
 */
export default function CurrencyGlyph({
  className,
  code,
}: {
  className?: string;
  code?: string | null;
}) {
  const symbol = code ? symbolFor(code) : getCurrencySymbol();
  const long = symbol.length > 1;
  return (
    <span
      aria-hidden
      data-currency-glyph={symbol}
      className={cn(
        'inline-flex select-none items-center justify-center font-semibold leading-none',
        className,
        long && 'w-auto min-w-[1em]'
      )}
      style={{ fontSize: long ? '0.7em' : '1em' }}
    >
      {symbol}
    </span>
  );
}
