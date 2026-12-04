'use client';

export type RequestTab = 'products' | 'sourcing' | 'quotations' | 'history';

const tabs = [
  ['products', 'Products'],
  ['sourcing', 'Sourcing'],
  ['quotations', 'Quotations'],
  ['history', 'History'],
] as const;

export const requestTabHash: Record<RequestTab, string> = {
  products: '#products', sourcing: '#sourcing', quotations: '#quotations', history: '#history',
};

/** Resolve a URL hash to a tab. Unknown hashes are quote deep links (#<quoteId>). */
export function requestTabFromHash(hash: string): RequestTab | null {
  if ((tabs.some(([id]) => id === hash))) return hash as RequestTab;
  if (hash === 'transcription') return 'products';
  return hash ? 'quotations' : null;
}

export default function RequestTabs({ active, onSelect }: { active: RequestTab; onSelect: (tab: RequestTab) => void }) {
  return <div role="tablist" aria-label="Request sections"
    className="sticky top-0 z-10 mb-4 flex gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800">
    {tabs.map(([id, caption]) => <button key={id} type="button" role="tab" aria-selected={active === id}
      onClick={() => onSelect(id as RequestTab)}
      className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-sm transition-colors ${active === id
        ? 'bg-white font-semibold text-brand shadow-sm dark:bg-gray-50'
        : 'text-gray-600 hover:text-gray-900'}`}>
      {caption}
    </button>)}
  </div>;
}
