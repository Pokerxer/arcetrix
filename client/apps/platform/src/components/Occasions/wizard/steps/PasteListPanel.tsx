'use client';
import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { money } from '@/components/Merchandising/offers';
import { listEntry, type ListEntry } from '@/lib/occasionListCoverage';
import { chooseSize, listLineToItem, mergeListItems, parseList, rankCandidates, searchQueries, unitPriceFor, withPackInfo, MAX_LIST_LINES, type ListCandidate, type ParsedListLine } from '@/lib/occasionListParse';
import type { BottleListItem } from '@/lib/weddingBottleList';
import { searchListCandidates, usePackInfo, usePastedListMatches } from '../usePastedListMatches';
import QuantityInput from './QuantityInput';

/** "I already have a list": paste a WhatsApp/notes list, review each line's
 * catalogue match, then write names/sizes/quantities (never prices) into the
 * planner's own list (`state.items`). See Occasions/README.md. */

const PLACEHOLDER = `e.g.
• Hennessy VS x 6
• 2 cartons Heineken
• Moet 12 bottles
• Coke 50
• water 10 packs`;

/** `manual`: a product added from the shop search, not a pasted line — it
 * survives "Match again". */
type RowOverride = { candidates?: ListCandidate[]; choice?: number; sizeIndex?: number; units?: number; removed?: true; manual?: true };

/** Shop search that widens like the matcher ("martell vsop" → "martell" →
 * "mart") until something comes back; best matches first. */
async function findInShop(q: string, signal: AbortSignal): Promise<ListCandidate[]> {
  let results: ListCandidate[] = [];
  for (const term of searchQueries(q)) {
    results = await searchListCandidates(term, signal);
    if (signal.aborted || results.length) break;
  }
  const ranked = rankCandidates(q, results);
  return (ranked.length ? ranked : results).slice(0, 6);
}
const UNIT_WORD: Record<string, string> = { carton: 'carton', case: 'case', crate: 'crate', pack: 'pack', can: 'can', bottle: 'bottle' };
const plural = (count: number, word: string) => `${count.toLocaleString('en-NG')} ${word}${count === 1 ? '' : 's'}`;
const stepperButton = 'flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg border text-lg font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40';
const unitLabel = (count: number, unit: string) => plural(count, unit === 'cans' ? 'can' : unit === 'cases' ? 'case' : 'bottle');

function Thumb({ candidate }: { candidate: ListCandidate | null }) {
  if (candidate?.image) return <Image src={candidate.image} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg bg-white object-contain ring-1 ring-gray-100" />;
  return <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#fff8ec] text-base text-[#7c1d1d] ring-1 ring-[#dfcfb8]">{candidate ? '🍾' : '?'}</span>;
}

/** The large bottle frame of the suggestions-mode brand rows (ChosenBrandRow). */
function BottleFrame({ candidate }: { candidate: ListCandidate | null }) {
  const frame = 'flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl sm:h-24 sm:w-20';
  if (candidate?.image) return <span className={`${frame} bg-white ring-1 ring-gray-200`}>
    <Image src={candidate.image} alt={candidate.name} width={96} height={112} className="h-full w-full object-contain p-1.5" />
  </span>;
  return <span aria-hidden className={`${frame} bg-[#fff8ec] text-2xl font-bold text-[#7c1d1d] ring-1 ring-[#dfcfb8]`}>{candidate ? '🍾' : '?'}</span>;
}

/** "More brands"-style tap-to-use tiles (BrandPicker). */
function OptionTiles({ title, options, line, onPick }: { title: string; options: ListCandidate[]; line: ParsedListLine; onPick: (option: ListCandidate) => void }) {
  return <div>
    <p className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{title}</p>
    <ul className="-mx-4 mt-2 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] sm:overflow-visible sm:px-0 sm:pb-0">
      {options.slice(0, 6).map(option => {
        const size = option.sizes[chooseSize(option, line)];
        return <li key={option.productId} className="w-[15.5rem] min-w-0 shrink-0 snap-start sm:w-auto">
          <button type="button" onClick={() => onPick(option)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-left hover:border-[#7c1d1d]/40">
            <Thumb candidate={option} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-sm font-semibold leading-5 text-gray-900">{option.name}</span>
              <span className="block text-xs text-gray-500">{size ? `${size.label} · ${money(size.price)}` : ''}</span>
            </span>
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7c1d1d]/10 text-lg font-bold text-[#7c1d1d]">＋</span>
          </button>
        </li>;
      })}
    </ul>
  </div>;
}

/** `onDraft` reports the rows under review (not yet added) so the sidebar
 * can count them against the guest plan and budget as the customer edits. */
export default function PasteListPanel({ items, onApply, onDraft }: { items: BottleListItem[]; onApply: (items: BottleListItem[]) => void; onDraft?: (entries: ListEntry[]) => void }) {
  const fieldId = useId();
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<{ lines: ParsedListLine[]; extra: number } | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [overrides, setOverrides] = useState<Record<number, RowOverride>>({});
  const [changing, setChanging] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [searchState, setSearchState] = useState<{ status: 'idle' | 'searching' | 'done' | 'failed'; results: ListCandidate[] }>({ status: 'idle', results: [] });
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(true);
  const searchAbort = useRef<AbortController | null>(null);
  const skipQuery = useRef<string | null>(null);
  const [shopQuery, setShopQuery] = useState('');
  const [shopState, setShopState] = useState<{ status: 'idle' | 'searching' | 'done' | 'failed'; results: ListCandidate[] }>({ status: 'idle', results: [] });
  const [shopNotice, setShopNotice] = useState('');
  const shopAbort = useRef<AbortController | null>(null);
  const matches = usePastedListMatches(parsed?.lines ?? [], runKey);

  function match() {
    const next = parseList(text);
    // Products added from the shop search stay on the list after a re-match.
    const kept = (parsed?.lines ?? []).flatMap((line, index) => overrides[index]?.manual && !overrides[index]?.removed ? [{ line, override: overrides[index] }] : []);
    const lines = [...next.lines, ...kept.map(entry => entry.line)].slice(0, MAX_LIST_LINES);
    setParsed({ lines, extra: next.extra });
    setOverrides(Object.fromEntries(kept.map((entry, offset) => [next.lines.length + offset, entry.override]).filter(([index]) => (index as number) < MAX_LIST_LINES)));
    setChanging(null); setNotice('');
    setRunKey(key => key + 1);
  }

  /** "Add more from the shop": a picked product becomes its own row (or adds one to its row). */
  function addProduct(option: ListCandidate) {
    const existing = rows.find(row => !row.removed && row.candidate?.productId === option.productId);
    if (existing) {
      patchRow(existing.index, { units: existing.units + 1 });
      setShopNotice(`${option.name} is already on your list — now ${existing.units + 1}.`);
      return;
    }
    if (active.length >= MAX_LIST_LINES) { setShopNotice(`Your list is full — a request holds ${MAX_LIST_LINES} lines.`); return; }
    const index = parsed?.lines.length ?? 0;
    setParsed(prev => ({ lines: [...(prev?.lines ?? []), { raw: option.name, name: option.name, quantity: 1, unit: null }], extra: prev?.extra ?? 0 }));
    patchRow(index, { candidates: [option], choice: 0, manual: true });
    setShopNotice(`Added ${option.name}.`);
  }
  const patchRow = (index: number, value: RowOverride) => setOverrides(prev => ({ ...prev, [index]: { ...prev[index], ...value } }));

  const chosen = (parsed?.lines ?? []).map((_, index) => {
    const override = overrides[index] ?? {};
    const candidates = override.candidates ?? matches[index]?.candidates ?? [];
    const choice = override.choice ?? (candidates.length ? 0 : -1);
    return { candidates, choice, picked: choice >= 0 ? candidates[choice] ?? null : null };
  });
  // Pack sizes and pack prices only come with the product page payload.
  const packInfos = usePackInfo(chosen.flatMap((entry, index) => entry.picked && !overrides[index]?.removed ? [entry.picked.slug] : []));
  const rows = (parsed?.lines ?? []).map((line, index) => {
    const override = overrides[index] ?? {};
    const found = matches[index];
    const { candidates, choice, picked } = chosen[index];
    const status = override.candidates ? 'done' : found?.status ?? 'searching';
    const candidate = picked ? withPackInfo(picked, packInfos[picked.slug]) : null;
    const packPending = Boolean(picked && !(picked.slug in packInfos));
    const sizeIndex = candidate ? override.sizeIndex ?? chooseSize(candidate, line) : -1;
    const base = listLineToItem(line, candidate, sizeIndex);
    const baseUnits = Number(base.quantity);
    // The stepper edits the row's own unit (bottles, cans, or cartons kept as written).
    const units = override.units ?? baseUnits;
    const item = { ...base, quantity: String(units) };
    // Not found: same-brand bottles the shop does have, offered as tap-to-use tiles.
    const closest = !candidate && !override.candidates ? found?.closest ?? [] : [];
    return { line, index, candidates, closest, status, candidate, sizeIndex, item, units, baseUnits, packPending, removed: Boolean(override.removed) };
  });
  const active = rows.filter(row => !row.removed);
  const searching = active.some(row => row.status === 'searching');
  const matched = active.filter(row => row.candidate).length;
  const priced = active.filter(row => row.candidate && row.item.unit !== 'cases' && row.candidate.sizes[row.sizeIndex]);
  const total = priced.reduce((sum, row) => sum + row.units * unitPriceFor(row.candidate!.sizes[row.sizeIndex], row.units), 0);
  const unpriced = active.length - priced.length;
  const draft = active.map(row => listEntry(row.item.name, row.candidate, row.candidate?.sizes[row.sizeIndex]?.label, row.units, row.item.unit));
  const draftKey = JSON.stringify(draft);
  // Report only when the rows' content changes (draftKey), not on every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onDraft?.(draft); }, [draftKey]);
  useEffect(() => () => onDraft?.([]), [onDraft]);

  /** Shop search inside "Change bottle" / "Search the shop for this". Widens
   * like the matcher ("martell vsop" → "martell" → "mart") until something
   * comes back, so a bottle the shop lacks still shows its brand. */
  async function search(index: number) {
    const q = query.trim();
    if (q.length < 2) return;
    searchAbort.current?.abort();
    const controller = new AbortController();
    searchAbort.current = controller;
    setSearchState({ status: 'searching', results: [] });
    try {
      const results = await findInShop(q, controller.signal);
      if (controller.signal.aborted) return;
      setSearchState({ status: 'done', results });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('[occasion planner] list search failed for line', index, error);
      setSearchState({ status: 'failed', results: [] });
    }
  }

  // Search as the customer types (and straight away when the panel opens with
  // the line's own name) — no need to find the Search button first.
  useEffect(() => {
    if (changing === null || query.trim().length < 2 || query === skipQuery.current) return;
    const timer = setTimeout(() => { void search(changing); }, 350);
    return () => clearTimeout(timer);
    // `search` reads the latest query; re-run only when the text or row changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, changing]);

  async function searchShop() {
    const q = shopQuery.trim();
    if (q.length < 2) return;
    shopAbort.current?.abort();
    const controller = new AbortController();
    shopAbort.current = controller;
    setShopState({ status: 'searching', results: [] });
    try {
      const results = await findInShop(q, controller.signal);
      if (!controller.signal.aborted) setShopState({ status: 'done', results });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('[occasion planner] shop search failed', error);
      setShopState({ status: 'failed', results: [] });
    }
  }
  useEffect(() => {
    if (shopQuery.trim().length < 2) { shopAbort.current?.abort(); setShopState({ status: 'idle', results: [] }); return; }
    const timer = setTimeout(() => { void searchShop(); }, 350);
    return () => clearTimeout(timer);
    // `searchShop` reads the latest query; re-run only when the text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopQuery]);

  function openChange(index: number) {
    searchAbort.current?.abort();
    const name = parsed?.lines[index]?.name ?? '';
    // A matched row already lists its other matches: wait for typing there.
    skipQuery.current = rows[index]?.candidate ? name : null;
    setChanging(current => current === index ? null : index);
    setQuery(name);
    setSearchState({ status: 'idle', results: [] });
  }

  function apply(replace: boolean) {
    const result = mergeListItems(items, active.map(row => row.item), replace);
    onApply(result.items);
    const unmatched = active.length - matched;
    setNotice(`${plural(active.length, 'line')} ${replace ? 'now make up' : 'added to'} your list${unmatched ? ` — ${unmatched} not found, our team will source ${unmatched === 1 ? 'it' : 'them'}` : ''}.${result.dropped ? ` ${result.dropped} did not fit: a request holds ${MAX_LIST_LINES} lines, so add the rest in your notes.` : ''}`);
    setParsed(null); setText(''); setChanging(null); setOpen(false);
  }

  if (!open) return <div className="rounded-2xl border border-[#dfcfb8] bg-[#fff8ec] px-4 py-3">
    {notice && <p role="status" className="text-sm font-semibold text-[#163a30]">{notice}</p>}
    <button type="button" onClick={() => { setOpen(true); setNotice(''); }} className="mt-1 min-h-[44px] text-sm font-semibold text-[#7c1d1d] underline">Paste another list</button>
  </div>;

  return <section aria-labelledby={`${fieldId}-title`} className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
    <h3 id={`${fieldId}-title`} className="text-base font-bold text-gray-950">Paste your list</h3>
    <p className="mt-1 text-xs leading-5 text-gray-600">Copy it straight from WhatsApp or your notes — one drink per line, with the number you need. We match each line to the shop; anything we can&apos;t find stays on your request for our team to source.</p>
    <label htmlFor={fieldId} className="sr-only">Your drinks list</label>
    <textarea id={fieldId} value={text} onChange={event => setText(event.target.value)} rows={7} maxLength={8000} placeholder={PLACEHOLDER}
      className="mt-3 block w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-[16px] leading-6 text-gray-900 placeholder:text-gray-400 focus:border-[#7c1d1d] focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/20 sm:text-sm" />
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" onClick={match} disabled={!text.trim()} className="min-h-[44px] rounded-xl bg-[#7c1d1d] px-5 text-sm font-semibold text-white hover:bg-[#571419] disabled:opacity-50">{parsed ? 'Match again' : 'Match my list'}</button>
    </div>

    <form onSubmit={event => { event.preventDefault(); void searchShop(); }} className="mt-4 border-t border-gray-100 pt-4">
      <label htmlFor={`${fieldId}-shop`} className="block text-sm font-bold text-gray-950">Add more from the shop</label>
      <p className="mt-0.5 text-xs leading-5 text-gray-600">Search for anything that&apos;s not on your list and tap to add it.</p>
      <div className="mt-2 flex gap-2">
        <input id={`${fieldId}-shop`} type="search" value={shopQuery} onChange={event => { setShopQuery(event.target.value); setShopNotice(''); }} placeholder="e.g. Moët, Coca-Cola, Jameson"
          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 text-[16px] text-gray-900 placeholder:text-gray-400 focus:border-[#7c1d1d] focus:outline-none focus:ring-2 focus:ring-[#7c1d1d]/20 sm:text-sm" />
        <button type="submit" disabled={shopQuery.trim().length < 2 || shopState.status === 'searching'} className="min-h-[44px] shrink-0 rounded-xl border border-[#7c1d1d] bg-white px-4 text-sm font-semibold text-[#7c1d1d] hover:bg-[#fff8ec] disabled:opacity-50">Search</button>
      </div>
    </form>
    <div aria-live="polite" className="mt-2 space-y-2">
      {shopNotice && <p className="text-xs font-semibold text-[#163a30]">{shopNotice}</p>}
      {shopState.status === 'searching' && <p className="text-xs text-gray-500">Searching the shop…</p>}
      {shopState.status === 'failed' && <p role="alert" className="text-xs text-red-700">Search failed. Try again in a moment.</p>}
      {shopState.status === 'done' && !shopState.results.length && <p className="text-xs text-gray-500">Nothing in the shop for &ldquo;{shopQuery.trim()}&rdquo;. Try a brand name, or add it to your pasted list and our team will source it.</p>}
    </div>
    {shopState.results.length > 0 && <div className="mt-2">
      <OptionTiles title="Tap to add to your list" options={shopState.results} line={{ raw: shopQuery, name: shopQuery, quantity: 1, unit: null }} onPick={addProduct} />
    </div>}

    {parsed && parsed.lines.length === 0 && <p role="alert" className="mt-3 text-xs text-red-700">We couldn&apos;t find any drinks in that text. Put one drink per line, like &ldquo;Hennessy VS x 6&rdquo;.</p>}
    {parsed && parsed.extra > 0 && <p className="mt-3 rounded-xl bg-[#fff8ec] px-3 py-2 text-xs leading-5 text-gray-700">Only the first {MAX_LIST_LINES} lines are used — a request holds {MAX_LIST_LINES}. Add the other {parsed.extra} in your notes on the next step.</p>}

    {rows.length > 0 && <div className="-mx-4 mt-4 min-w-0 overflow-hidden border-y border-gray-200 bg-white sm:mx-0 sm:rounded-2xl sm:border sm:shadow-[0_1px_2px_rgba(53,16,20,0.05)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-4 sm:px-5">
        <div>
          <p className="text-base font-bold text-gray-950">Your pasted list</p>
          <p className="text-xs text-gray-500">{searching ? 'Matching each line to the shop…' : `${matched} of ${active.length} matched to the shop`}</p>
        </div>
      </div>
      <ul aria-label="Your matched list" aria-busy={searching} className="space-y-2.5 bg-gray-50/60 p-2 sm:space-y-3 sm:p-4">
        {rows.map(row => {
          const { line, index, candidate, item, units } = row;
          if (row.removed) return <li key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-gray-200 px-3 py-0.5 sm:px-4">
            <span className="min-w-0 truncate text-xs text-gray-400 line-through">{line.raw}</span>
            <button type="button" onClick={() => patchRow(index, { removed: undefined })} className="min-h-[44px] text-xs font-semibold text-[#7c1d1d] underline">Undo</button>
          </li>;
          const size = candidate?.sizes[row.sizeIndex];
          const packWord = line.unit && ['carton', 'case', 'crate', 'pack'].includes(line.unit) ? UNIT_WORD[line.unit] : '';
          const kept = Boolean(packWord) && item.unit === 'cases';
          const unitWord = kept ? packWord : item.unit === 'cans' ? 'can' : 'bottle';
          const unitPrice = size ? unitPriceFor(size, units) : 0;
          const subtotal = candidate && size && !kept ? units * unitPrice : 0;
          const name = candidate?.name ?? `${line.name}${line.sizeLabel ? ` ${line.sizeLabel}` : ''}`;
          const notFound = !candidate && row.status !== 'searching';
          return <li key={index} className={`rounded-2xl border p-3 sm:p-4 ${notFound ? 'border-dashed border-[#dfcfb8] bg-[#fff8ec]/60' : 'border-gray-200 bg-white shadow-[0_1px_2px_rgba(53,16,20,0.05)]'}`}>
            <div className="flex items-start gap-3">
              {row.status === 'searching' ? <span aria-hidden className="h-20 w-16 shrink-0 animate-pulse rounded-xl bg-gray-100 sm:h-24 sm:w-20" /> : <BottleFrame candidate={candidate} />}
              <div className="min-w-0 flex-1">
                {/* The customer's own line, as the chat bubble it was pasted from. */}
                <p className="inline-flex max-w-full items-center rounded-lg rounded-bl-sm bg-[#163a30]/[0.07] px-2 py-1 text-[11px] leading-4 text-[#163a30]">
                  {overrides[index]?.manual ? <span className="truncate">Added from the shop</span> : <><span className="sr-only">From your list: </span><span className="truncate">&ldquo;{line.raw}&rdquo;</span></>}
                </p>
                {row.status === 'searching' ? <p className="mt-2 text-sm text-gray-500">Finding {line.name}…</p> : <>
                  <p className="mt-1.5 line-clamp-2 text-sm font-bold leading-5 text-gray-950 sm:text-[15px]">{name}</p>
                  {candidate && size && <p className="mt-0.5 text-xs leading-5 text-gray-600">
                    <span className="font-semibold text-gray-800">{size.label}</span>
                    <span aria-hidden> · </span>
                    {unitPrice < size.price
                      ? <><s className="text-gray-400">{money(size.price)}</s> <span className="font-semibold text-[#163a30]">{money(unitPrice)}</span> each</>
                      : `${money(size.price)} each`}
                  </p>}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {!candidate && <span className="rounded-full bg-[#7c1d1d]/10 px-2 py-0.5 text-[11px] font-semibold text-[#7c1d1d]">{row.status === 'failed' ? 'Search failed — our team will source it' : 'Not found — our team will source it'}</span>}
                    {candidate && size && unitPrice < size.price && <span className="whitespace-nowrap rounded-full bg-[#163a30] px-2 py-0.5 text-[11px] font-semibold text-white">Pack price</span>}
                    {packWord && !kept && <span className="whitespace-nowrap rounded-full bg-[#163a30]/10 px-2 py-0.5 text-[11px] font-semibold text-[#163a30]">{plural(line.quantity ?? 1, packWord)} = {unitLabel(row.baseUnits, item.unit)}</span>}
                    {candidate && size?.packSize && size.packPrice && unitPrice === size.price && !kept && <span className="whitespace-nowrap rounded-full bg-[#163a30]/10 px-2 py-0.5 text-[11px] font-semibold text-[#163a30]">{money(size.packPrice)} each from {size.packSize}</span>}
                    {kept && <span className="rounded-full bg-[#fff8ec] px-2 py-0.5 text-[11px] font-semibold text-[#7c1d1d] ring-1 ring-[#dfcfb8]">{row.packPending ? 'Checking pack size…' : 'Pack size to confirm'}</span>}
                    {line.sizeMl && size?.volumeMl && Math.abs(size.volumeMl - line.sizeMl) > 5 && <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{line.sizeLabel} not listed</span>}
                    {line.quantity === null && <span className="whitespace-nowrap rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">No number given</span>}
                  </div>
                  <button type="button" aria-expanded={changing === index} onClick={() => openChange(index)}
                    className="-my-1 block min-h-[44px] text-left text-xs font-semibold text-[#7c1d1d] underline underline-offset-2 hover:text-[#571419]">{changing === index ? 'Close' : candidate ? 'Change bottle or size' : 'Search the shop for this'}</button>
                </>}
              </div>
              <button type="button" onClick={() => { patchRow(index, { removed: true }); if (changing === index) setChanging(null); }} aria-label={`Remove ${name}`} title="Remove this line"
                className="-mr-2 -mt-2 flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>
            </div>
            {row.status !== 'searching' && <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-gray-100 pt-3 sm:ml-[5.75rem]">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1" role="group" aria-label={`${name} quantity`}>
                  <button type="button" aria-label={`Decrease ${name}`} className={`${stepperButton} border-gray-200 text-gray-700 hover:bg-gray-50`}
                    disabled={units <= 1} onClick={() => patchRow(index, { units: units - 1 })}>−</button>
                  <QuantityInput value={units} max={9999} label={`${name} quantity`} className="text-[16px]" onCommit={next => patchRow(index, { units: Math.max(1, next) })} />
                  <button type="button" aria-label={`Increase ${name}`} className={`${stepperButton} border-[#7c1d1d] bg-[#7c1d1d] text-white hover:bg-[#571419]`}
                    disabled={units >= 9999} onClick={() => patchRow(index, { units: units + 1 })}>+</button>
                </div>
                <span className="text-xs font-semibold text-gray-600">{unitWord}{units === 1 ? '' : 's'}</span>
              </div>
              <div className="flex w-full items-baseline justify-between gap-3 sm:ml-auto sm:block sm:w-auto sm:text-right">
                {subtotal > 0 ? <>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">Subtotal</p>
                  <p className="text-base font-black tabular-nums leading-6 text-gray-950 sm:text-lg">{money(subtotal)}</p>
                </> : <p className="text-xs font-semibold text-gray-500 sm:text-right">Priced by our team</p>}
              </div>
            </div>}
            {row.closest.length > 0 && changing !== index && <div className="mt-3 sm:ml-[5.75rem]">
              <OptionTiles title="Closest in the shop — tap to use" options={row.closest} line={line}
                onPick={option => patchRow(index, { candidates: row.closest, choice: row.closest.indexOf(option), sizeIndex: undefined, units: undefined })} />
            </div>}
            {changing === index && <div className="-mx-3 -mb-3 mt-3 space-y-3 rounded-b-2xl border-t border-gray-100 bg-gray-50/70 px-3 py-3 sm:-mx-4 sm:-mb-4 sm:px-4">
              {candidate && candidate.sizes.length > 1 && <fieldset>
                <legend className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Size</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {candidate.sizes.map((option, sizeIndex) => <button key={option.label} type="button" aria-pressed={sizeIndex === row.sizeIndex} onClick={() => patchRow(index, { sizeIndex, units: undefined })}
                    className={`min-h-[44px] rounded-full border px-3 text-xs font-semibold ${sizeIndex === row.sizeIndex ? 'border-[#7c1d1d] bg-[#7c1d1d] text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-[#7c1d1d]/40'}`}>{option.label} · {money(option.price)}</button>)}
                </div>
              </fieldset>}
              {row.candidates.length > 1 && <OptionTiles title="Other matches — tap to use" options={row.candidates.filter(option => option.productId !== candidate?.productId)} line={line}
                onPick={option => patchRow(index, { candidates: row.candidates, choice: row.candidates.indexOf(option), sizeIndex: undefined, units: undefined })} />}
              <form onSubmit={event => { event.preventDefault(); void search(index); }}>
                <label htmlFor={`${fieldId}-search-${index}`} className="block text-[11px] font-bold uppercase tracking-wide text-gray-500">Search the shop</label>
                <div className="mt-2 flex gap-2">
                  <input id={`${fieldId}-search-${index}`} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. a brand name"
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-gray-200 bg-white px-3 text-[16px] text-gray-900 focus:border-[#7c1d1d] focus:outline-none sm:text-sm" />
                  <button type="submit" disabled={query.trim().length < 2 || searchState.status === 'searching'} className="min-h-[44px] shrink-0 rounded-xl border border-[#7c1d1d] bg-white px-4 text-sm font-semibold text-[#7c1d1d] disabled:opacity-50">Search</button>
                </div>
              </form>
              {searchState.status === 'searching' && <p className="text-xs text-gray-500">Searching…</p>}
              {searchState.status === 'failed' && <p role="alert" className="text-xs text-red-700">Search failed. Try again in a moment.</p>}
              {searchState.status === 'done' && !searchState.results.length && <p className="text-xs text-gray-500">Nothing in the shop for that — keep the line as written and our team will source it.</p>}
              {searchState.results.length > 0 && <OptionTiles title="Search results — tap to use" options={searchState.results} line={line}
                onPick={option => { patchRow(index, { candidates: searchState.results, choice: searchState.results.indexOf(option), sizeIndex: undefined, units: undefined }); setChanging(null); }} />}
              {candidate && <button type="button" onClick={() => { patchRow(index, { choice: -1, units: undefined }); setChanging(null); }} className="min-h-[44px] text-xs font-semibold text-gray-600 underline">Keep &ldquo;{line.name}&rdquo; as written — our team sources it</button>}
            </div>}
          </li>;
        })}
      </ul>
      {active.length > 0 && <div className="border-t border-gray-100 bg-gray-50/60 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-gray-950">List total <span className="ml-1 text-xs font-semibold text-gray-500">{plural(active.length, 'line')}{unpriced ? ` · ${unpriced} priced by our team` : ''}</span></p>
          {total > 0 && <p className="text-lg font-black tabular-nums text-gray-950">≈ {money(total)}</p>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => apply(false)} disabled={searching} className="min-h-[44px] rounded-xl bg-[#163a30] px-5 text-sm font-semibold text-white hover:bg-[#0f2a22] disabled:opacity-50">{items.length ? `Add ${plural(active.length, 'line')} to my list` : active.length === 1 ? 'Use this line' : `Use these ${plural(active.length, 'line')}`}</button>
          {items.length > 0 && <button type="button" onClick={() => apply(true)} disabled={searching} className="min-h-[44px] rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 hover:border-[#7c1d1d]/40 disabled:opacity-50">Replace my list ({plural(items.length, 'line')})</button>}
        </div>
        <p className="mt-2 text-[11px] leading-5 text-gray-500">Prices are today&apos;s shop prices, for reference only — your request carries names, sizes and quantities, and our team confirms the final price before you pay anything.</p>
      </div>}
    </div>}
  </section>;
}
