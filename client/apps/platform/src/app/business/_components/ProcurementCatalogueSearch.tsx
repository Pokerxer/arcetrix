import { useId } from 'react';
import { PiMagnifyingGlass, PiX } from 'react-icons/pi';

const maxTerms = 8;
const separator = /[,;\n]/;
const normalizeTerms = (terms: string[]) => [...new Set(terms.map(term => term.trim().slice(0, 120)).filter(Boolean))];

export function catalogueSearchQuery(value: string) {
  return normalizeTerms(value.split(separator)).slice(0, maxTerms).join(', ');
}

export default function ProcurementCatalogueSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const helpId = useId();
  const parts = value.split(separator);
  const draft = parts.pop() || '';
  const terms = normalizeTerms(parts);

  function update(next: string[], text = '') {
    const committed = normalizeTerms(next).slice(0, maxTerms);
    const input = committed.length < maxTerms ? text.trimStart().slice(0, 120) : '';
    onChange(committed.length ? `${committed.join(', ')}, ${input}` : input);
  }

  function inputChanged(text: string) {
    const next = text.split(separator);
    const uncommitted = next.pop();
    update([...terms, ...next], uncommitted);
  }

  return <div className="min-w-0">
    <div className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1.5 focus-within:border-[#b20202] focus-within:bg-white">
      <PiMagnifyingGlass aria-hidden className="ml-1 size-5 shrink-0 text-zinc-500" />
      {terms.map(term => <span key={term} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-red-100 bg-red-50 pl-2 text-xs font-medium text-[#b20202]">
        <span className="max-w-40 truncate">{term}</span>
        <button type="button" aria-label={`Remove search ${term}`} onClick={() => update(terms.filter(item => item !== term), draft)}
          className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-[#b20202]"><PiX aria-hidden /></button>
      </span>)}
      <input aria-label="Search catalogue" aria-describedby={helpId} value={draft} readOnly={terms.length >= maxTerms}
        enterKeyHint="search" placeholder={terms.length ? 'Add another product…' : 'Search products, SKU or barcode'}
        className="min-h-9 min-w-28 flex-1 bg-transparent text-sm text-zinc-950 focus:outline-none"
        onChange={event => inputChanged(event.target.value)}
        onPaste={event => {
          const text = event.clipboardData.getData('text');
          if (terms.length >= maxTerms || !separator.test(text)) return;
          event.preventDefault();
          inputChanged(draft.slice(0, event.currentTarget.selectionStart ?? 0) + text + draft.slice(event.currentTarget.selectionEnd ?? draft.length));
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            if (draft.trim()) update([...terms, draft]);
          } else if (event.key === 'Backspace' && !draft && terms.length) {
            update(terms.slice(0, -1));
          }
        }} />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}
        className="grid size-9 shrink-0 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#b20202]"><PiX aria-hidden /></button>}
    </div>
    <p id={helpId} className="mt-1.5 text-xs text-zinc-600">{terms.length >= maxTerms
      ? 'Remove a search term to add another.'
      : 'Press Enter or use commas to add terms. Results match any term.'}</p>
  </div>;
}
