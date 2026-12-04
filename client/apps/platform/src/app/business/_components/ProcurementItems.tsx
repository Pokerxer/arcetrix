'use client';

import { useState, type DragEvent, type ReactNode } from 'react';
import { PiArrowDown, PiArrowUp, PiCaretDown, PiDotsSixVertical, PiMinusBold, PiPlusBold, PiScan, PiX } from 'react-icons/pi';
import { BusinessArea, BusinessField, BusinessLink, BusinessSelect, panel, quietButton } from './BusinessUI';
import type { RequestItem } from './business-types';
import CataloguePicker from './CataloguePicker';
import ProcurementThumbnail from './ProcurementThumbnail';

export type EditorItem = RequestItem & { editorKey: string; stagingId?: string };
export const blankItem: RequestItem = { name: '', quantity: 1, unit: 'bottle' };
const units = ['bottle', 'pack', 'carton', 'case', 'crate', 'can', 'keg', 'unit'];
const stepperButton = 'grid size-11 shrink-0 place-items-center hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#b20202] disabled:opacity-40 aria-disabled:opacity-40';

type ReorderControls = {
  dragging: boolean;
  target: boolean;
  start: (event: DragEvent<HTMLButtonElement>) => void;
  hover: (event: DragEvent<HTMLLIElement>) => void;
  drop: (event: DragEvent<HTMLLIElement>) => void;
  stop: () => void;
  up?: () => void;
  down?: () => void;
};

function ProcurementRow({ item, busy, change, remove, reorder }: {
  item: EditorItem;
  busy: boolean;
  change: (change: Partial<RequestItem>) => void;
  remove: () => void;
  reorder?: ReorderControls;
}) {
  const [showDetails, setShowDetails] = useState(!item.product && !item.name);
  const needsName = !item.product && !item.name.trim();
  const editing = showDetails || needsName;
  const name = item.name || 'Custom product';

  return <li className={`p-3 sm:p-4 ${reorder?.target ? 'bg-red-50 ring-2 ring-inset ring-[#b20202]' : ''} ${reorder?.dragging ? 'opacity-50' : ''}`}
    onDragOver={reorder?.hover} onDrop={reorder?.drop}>
    <div className="flex items-start gap-3 sm:gap-4">
      <ProcurementThumbnail src={item.image} name={name} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="break-words text-sm font-semibold text-gray-900 sm:text-base">{name}</h3>
            <p className="mt-1 break-words text-xs text-gray-600">{[item.brand, item.size, item.packaging].filter(Boolean).join(' · ')}</p>
            <span className="mt-1 inline-block text-xs font-medium text-gray-600">{item.product ? 'Catalogue product' : 'External sourcing'}</span>
          </div>
          <button type="button" aria-label={`Remove ${name}`} onClick={remove} disabled={busy}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-[#b20202] focus-visible:outline-2 focus-visible:outline-[#b20202]">
            <PiX size={16} aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="inline-flex max-w-full items-center rounded-lg border border-gray-200">
            <button type="button" className={stepperButton} aria-label={`Decrease quantity for ${name}`} disabled={busy || item.quantity <= 1} onClick={() => change({ quantity: Math.max(1, item.quantity - 1) })}><PiMinusBold size={12} aria-hidden /></button>
            <input className="w-14 min-w-0 appearance-none border-x border-gray-200 bg-white py-2 text-center text-base font-semibold [appearance:textfield] focus-visible:outline-2 focus-visible:outline-[#b20202] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              aria-label={`Quantity for ${name}`} type="number" min={1} max={100000} step={1} inputMode="numeric" value={item.quantity || ''} disabled={busy}
              onChange={event => change({ quantity: Number(event.target.value) })} required />
            <button type="button" className={stepperButton} aria-label={`Increase quantity for ${name}`} disabled={busy || item.quantity >= 100000} onClick={() => change({ quantity: Math.min(100000, item.quantity + 1) })}><PiPlusBold size={12} aria-hidden /></button>
          </div>
          <span className="text-xs text-gray-600">{item.unit || 'unit'}</span>
          {reorder && <div role="group" aria-label={`Reorder ${name}`} className="flex max-w-full items-center rounded-lg border border-zinc-200">
            <button type="button" className={`${stepperButton} hidden cursor-grab [@media(pointer:fine)]:grid`} draggable={!busy}
              disabled={busy} aria-label={`Drag to reorder ${name}`} title="Drag to reorder" onDragStart={reorder.start} onDragEnd={reorder.stop}
              onKeyDown={event => {
                if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                event.preventDefault();
                if (event.key === 'ArrowUp') reorder.up?.();
                else reorder.down?.();
              }}><PiDotsSixVertical aria-hidden /></button>
            <button type="button" className={stepperButton} disabled={busy} aria-disabled={!reorder.up} aria-label={`Move ${name} up`} onClick={reorder.up}><PiArrowUp aria-hidden /></button>
            <button type="button" className={stepperButton} disabled={busy} aria-disabled={!reorder.down} aria-label={`Move ${name} down`} onClick={reorder.down}><PiArrowDown aria-hidden /></button>
          </div>}
        </div>
        <button type="button" aria-expanded={editing} aria-controls={`details-${item.editorKey}`} disabled={needsName} onClick={() => setShowDetails(current => !current)}
          className="mt-1 inline-flex min-h-11 items-center gap-1 text-left text-xs font-semibold text-[#b20202] hover:underline focus-visible:outline-2 focus-visible:outline-[#b20202]">
          {editing ? 'Hide' : 'Edit'} product details <PiCaretDown aria-hidden className={editing ? 'rotate-180' : undefined} />
        </button>
      </div>
    </div>
    <fieldset hidden={!editing} disabled={busy} id={`details-${item.editorKey}`} className="mt-2 min-w-0 rounded-lg bg-gray-50 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {!item.product && <BusinessField label="Product name" value={item.name} onChange={event => change({ name: event.target.value })} required={editing} maxLength={200} />}
        <BusinessField label="Brand (optional)" value={item.brand || ''} onChange={event => change({ brand: event.target.value })} maxLength={120} />
        <BusinessField label="Size (optional)" value={item.size || ''} onChange={event => change({ size: event.target.value })} maxLength={100} />
        <BusinessField label="Packaging (optional)" value={item.packaging || ''} onChange={event => change({ packaging: event.target.value })} maxLength={100} />
        <BusinessSelect label="Unit" value={item.unit || 'unit'} onChange={event => change({ unit: event.target.value })}>
          {!units.includes(item.unit) && item.unit && <option>{item.unit}</option>}
          {units.map(unit => <option key={unit}>{unit}</option>)}
        </BusinessSelect>
        <div className="sm:col-span-2"><BusinessArea label="Product notes (optional)" value={item.specifications || ''} onChange={event => change({ specifications: event.target.value })} maxLength={1000} /></div>
        <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={Boolean(item.allowAlternatives)} onChange={event => change({ allowAlternatives: event.target.checked })} /> Accept alternatives for review</label>
      </div>
    </fieldset>
  </li>;
}

export default function ProcurementItems({ items, add, setItems, busy, children }: { children?: ReactNode; items: EditorItem[]; add: (item: RequestItem) => void; setItems: (items: EditorItem[]) => void; busy: boolean }) {
  const [dragging, setDragging] = useState<string>();
  const [target, setTarget] = useState<string>();
  const [announcement, setAnnouncement] = useState('');

  function stopDrag() {
    setDragging(undefined);
    setTarget(undefined);
  }

  function move(from: number, to: number) {
    if (busy || from < 0 || to < 0 || to >= items.length || from === to) return;
    const ordered = [...items];
    const [item] = ordered.splice(from, 1);
    ordered.splice(to, 0, item);
    setItems(ordered);
    setAnnouncement(`${item.name || 'Custom product'} moved to position ${to + 1} of ${items.length}.`);
  }

  return <section aria-labelledby="procurement-products" className={`${panel} space-y-4`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="procurement-products" tabIndex={-1} className="scroll-mt-36 text-lg font-semibold">Products</h2>
        <p className="mt-1 text-sm text-zinc-600">Search the catalogue or add a product for us to source.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <CataloguePicker onAdd={add} lines={items} setLines={setItems} disabled={busy} />
        <a href="#request-attachments" className={quietButton}><PiScan aria-hidden /> Scan &amp; Match</a>
      </div>
    </div>
    {children}
    {!!items.length && <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
      {items.map((item, index) => <ProcurementRow key={item.editorKey} item={item} busy={busy}
        reorder={items.length > 1 ? {
          dragging: dragging === item.editorKey,
          target: target === item.editorKey && dragging !== item.editorKey,
          up: index > 0 ? () => move(index, index - 1) : undefined,
          down: index < items.length - 1 ? () => move(index, index + 1) : undefined,
          start: event => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('application/x-drinksharbour-request-line', item.editorKey);
            setDragging(item.editorKey);
          },
          hover: event => {
            if (!dragging || busy) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setTarget(item.editorKey);
          },
          drop: event => {
            if (!dragging) return;
            event.preventDefault();
            move(items.findIndex(row => row.editorKey === dragging), index);
            stopDrag();
          },
          stop: stopDrag,
        } : undefined}
        change={change => setItems(items.map(row => row.editorKey === item.editorKey ? { ...row, ...change } : row))}
        remove={() => setItems(items.filter(row => row.editorKey !== item.editorKey))} />)}
    </ul>}
    <p role="status" className="sr-only">{announcement}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={quietButton} disabled={busy || items.length >= 200} onClick={() => add(blankItem)}>Add custom item</button>
      {!items.length && <BusinessLink href="/shop" tone="quiet">Browse products</BusinessLink>}
    </div>
  </section>;
}
