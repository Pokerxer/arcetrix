'use client';

import { useState } from 'react';
import type { MarketplaceOffer, Offer, Supplier } from './sourcing-types';
import { buttonClass, Field, inputClass, label, money } from './ui';
import { getCurrencySymbol } from '@/lib/currency';

const numeric = [
  ['availableQuantity', 'Available quantity', '1'],
  ['allocatedQuantity', 'Allocated quantity', '1'],
  ['minimumQuantity', 'Minimum quantity', '1'],
  ['unitCost', `Unit cost (${getCurrencySymbol()})`, '0.01'],
  ['transportCost', `Transport per offer (${getCurrencySymbol()})`, '0.01'],
  ['leadDays', 'Lead time (days)', '1'],
] as const;

export function marketplaceChoices(list: MarketplaceOffer[]) {
  return list.flatMap((offer) => offer.sizes.flatMap((size) => size.warehouses.map((warehouse) => ({
    key: [offer.tenantId, offer.subProductId, size.sizeId, warehouse.warehouseId].join(':'),
    label: `${offer.tenantName} · ${size.displayName} · ${warehouse.warehouseName || warehouse.warehouseId} · ${warehouse.availableStock} in stock`,
    available: warehouse.availableStock,
    platformCostPrice: size.platformCostPrice,
  }))));
}

export function readOffer(form: FormData, row: string): Offer {
  const value = (name: string) => String(form.get(`${row}:${name}`) || '').trim();
  const source = value('source');
  const [tenantId, subProductId, sizeId, warehouseId] = source.split(':');
  const verifiedAt = value('verifiedAt');
  const validUntil = value('validUntil');
  return {
    ...(source.includes(':') ? { tenantId, subProductId, sizeId, warehouseId } : { supplierId: source }),
    ...(value('productId') && { productId: value('productId') }),
    ...(value('marketplaceAutomatic') === 'true' && { marketplaceAutomatic: true }),
    ...Object.fromEntries(numeric.flatMap(([key]) => value(key) === '' ? [] : [[key, Number(value(key))]])),
    ...(verifiedAt && { verifiedAt: new Date(verifiedAt).toISOString() }),
    ...(validUntil && { validUntil: new Date(validUntil).toISOString() }),
    alternativeName: value('alternativeName'),
    reference: value('reference'),
    notes: value('notes'),
  };
}

/** Marketplace rows chosen on the line keep their saved details — no form. */
export function savedOffer(saved: Offer, allocation: string): Offer {
  return { ...saved, allocatedQuantity: Number(allocation || saved.allocatedQuantity || 0) };
}

function localTime(value?: string) {
  if (!value) return '';
  const instant = new Date(value);
  instant.setMinutes(instant.getMinutes() - instant.getTimezoneOffset());
  return instant.toISOString().slice(0, 16);
}

export default function SourcingOffer({ row, index, saved, suppliers, marketplace, remove, allowAlternatives, allocation, setAllocation, costUnit }: {
  row: string;
  index: number;
  saved?: Offer;
  suppliers: Supplier[];
  marketplace: ReturnType<typeof marketplaceChoices>;
  remove: () => void;
  allowAlternatives?: boolean;
  allocation: string;
  costUnit?: string;
  setAllocation: (value: string) => void;
}) {
  const currentSource = saved?.supplierId || (saved?.tenantId
    ? [saved.tenantId, saved.subProductId, saved.sizeId, saved.warehouseId].join(':')
    : '');
  const [source, setSource] = useState(currentSource);
  const [originalDetails, setOriginalDetails] = useState(true);
  const option = marketplace.find((entry) => entry.key === source);
  const hasSource = suppliers.some((supplier) => supplier._id === source) || !!option;
  const details = originalDetails ? saved : undefined;
  const automatic = !!saved?.marketplaceAutomatic;

  return <fieldset className="min-w-0 rounded-lg border border-muted p-3 sm:p-4">
    <legend className="px-2 text-sm font-semibold">Supplier offer {index + 1}</legend>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2">
        <Field label="Source">
          {automatic ? <>
            <input type="hidden" name={`${row}:source`} value={source} />
            {saved.productId && <input type="hidden" name={`${row}:productId`} value={saved.productId} />}
            <input type="hidden" name={`${row}:marketplaceAutomatic`} value="true" />
            <span className="break-words rounded-lg bg-gray-50 p-2 text-sm">{option?.label || 'Marketplace warehouse'} · {money(saved?.unitCost || 0)} per requested unit</span>
          </> : <select name={`${row}:source`} className={inputClass} value={source} required onChange={(event) => {
            setSource(event.target.value);
            setOriginalDetails(false);
            setAllocation('');
          }}>
            <option value="">Choose an external supplier</option>
            {!!source && (source.includes(':') || !hasSource) && <option value={source}>{option?.label || `Previously selected source (${source.split(':').at(-1)})`}</option>}
            {!!suppliers.length && <optgroup label="External suppliers">
              {suppliers.map((supplier) => <option key={supplier._id} value={supplier._id}>{supplier.name} · {label(supplier.status)}</option>)}
            </optgroup>}
          </select>}
        </Field>
      </div>
      <button type="button" className={`${buttonClass} self-end`} aria-label={`Remove supplier offer ${index + 1}`} onClick={remove}>Remove offer</button>
      <div key={source} className="col-span-full grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {numeric.map(([key, title, step]) => {
          const marketplaceStock = key === 'availableQuantity' && option && !automatic;
          const props = key === 'allocatedQuantity'
            ? { value: allocation, onChange: (event: React.ChangeEvent<HTMLInputElement>) => setAllocation(event.target.value) }
            : marketplaceStock ? { value: option.available, readOnly: true }
              : { defaultValue: details?.[key] ?? (key === 'unitCost' ? option?.platformCostPrice : undefined) };
          const max = key === 'leadDays' ? 365 : step === '1' ? 100_000_000 : 10_000_000_000;
          const locked = automatic && ['availableQuantity', 'allocatedQuantity', 'unitCost'].includes(key);
          return <Field key={key} label={key === 'unitCost' && costUnit ? `Cost per ${costUnit} (${getCurrencySymbol()})` : title}><input {...props} readOnly={!!marketplaceStock || locked} name={`${row}:${key}`} type="number" min="0" max={max} step={step} className={inputClass} required={key === 'unitCost' && Number(allocation) > 0} /></Field>;
        })}
        <Field label="Availability verified"><input name={`${row}:verifiedAt`} type="datetime-local" className={inputClass} required={Number(allocation) > 0} defaultValue={localTime(details?.verifiedAt)} /></Field>
        <Field label="Offer valid until"><input name={`${row}:validUntil`} type="datetime-local" className={inputClass} defaultValue={localTime(details?.validUntil)} /></Field>
        <Field label="Supplier quote reference"><input name={`${row}:reference`} className={inputClass} defaultValue={details?.reference} maxLength={240} /></Field>
        {allowAlternatives && !automatic && <Field label="Alternative product"><input name={`${row}:alternativeName`} className={inputClass} defaultValue={details?.alternativeName} maxLength={180} /></Field>}
        <div className="sm:col-span-2"><Field label="Offer notes"><input name={`${row}:notes`} className={inputClass} defaultValue={details?.notes} maxLength={1500} /></Field></div>
      </div>
    </div>
  </fieldset>;
}
