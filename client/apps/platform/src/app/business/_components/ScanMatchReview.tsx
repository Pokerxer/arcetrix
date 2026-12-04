import { BusinessField, BusinessSelect, Notice, businessButton, quietButton } from './BusinessUI';
import ProcurementThumbnail from './ProcurementThumbnail';
import type { RequestItem } from './business-types';

type Match = { status: 'exact' | 'possible' | 'external'; candidates: { product: string; name: string; brand?: string; image?: string }[] };
export type SuggestedItem = RequestItem & { match?: Match };
export type ScannedLine = SuggestedItem & { reviewKey: string; attachmentId: string; originalName: string; originalBrand?: string };

const matchLabels = { exact: 'Exact match found', possible: 'Possible matches', external: 'External sourcing' };

export default function ScanMatchReview({ lines, onChange, onAdd, remainingItems, disabled }: {
  lines: ScannedLine[];
  onChange: (lines: ScannedLine[]) => void;
  onAdd: (items: RequestItem[]) => void;
  remainingItems: number;
  disabled: boolean;
}) {
  const invalid = lines.some(item => !item.name.trim() || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100000);
  function update(key: string, changes: Partial<ScannedLine>) {
    onChange(lines.map(line => line.reviewKey === key ? { ...line, ...changes } : line));
  }

  return <section aria-labelledby="scan-review-heading" className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 sm:p-4">
    <h3 id="scan-review-heading" tabIndex={-1} className="scroll-mt-36 font-semibold">Extracted suggestions</h3>
    <p className="text-sm text-zinc-600">Check the quantities and choose a catalogue match or keep the requested product for sourcing.</p>
    <ul className="divide-y divide-zinc-200">
      {lines.map((item, index) => <li key={item.reviewKey} className="space-y-3 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="min-w-0 break-words font-semibold">{item.originalName}</p>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.product ? 'bg-green-50 text-green-800' : 'bg-white text-zinc-700'}`}>
            {item.product ? 'Catalogue product selected' : item.match ? matchLabels[item.match.status] : 'Review product'}
          </span>
        </div>
        {!!item.match?.candidates.length && <div className="flex items-end gap-2">
          {item.image && <ProcurementThumbnail src={item.image} name={item.name} variant="compact" />}
          <div className="min-w-0 flex-1"><BusinessSelect label="Catalogue match" aria-label={`Catalogue match for ${item.originalName}`} value={item.product || ''} disabled={disabled} onChange={event => {
            const candidate = item.match?.candidates.find(row => row.product === event.target.value);
            update(item.reviewKey, { product: candidate?.product, image: candidate?.image, name: candidate?.name ?? item.originalName, brand: candidate ? candidate.brand : item.originalBrand });
          }}>
            <option value="">Keep for external sourcing</option>
            {item.match.candidates.map(candidate => <option key={candidate.product} value={candidate.product}>{candidate.name}</option>)}
          </BusinessSelect></div>
        </div>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
          <div className="col-span-2 min-w-0 sm:col-span-1"><BusinessField label="Product" value={item.name} maxLength={200} disabled={disabled || Boolean(item.product)}
            onChange={event => update(item.reviewKey, { name: event.target.value })} /></div>
          <BusinessField label="Quantity" type="number" min={1} max={100000} step={1} disabled={disabled}
            value={item.quantity || ''} onChange={event => update(item.reviewKey, { quantity: Number(event.target.value) })} />
          <BusinessField label="Unit" value={item.unit} maxLength={40} disabled={disabled} onChange={event => update(item.reviewKey, { unit: event.target.value })} />
          <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-3">
            <BusinessField label="Size" value={item.size || ''} maxLength={100} disabled={disabled}
              onChange={event => update(item.reviewKey, { size: event.target.value })} />
            <BusinessField label="Packaging" value={item.packaging || ''} maxLength={100} disabled={disabled}
              onChange={event => update(item.reviewKey, { packaging: event.target.value })} />
          </div>
        </div>
        <button type="button" className={quietButton} disabled={disabled} onClick={() => onChange(lines.filter(line => line.reviewKey !== item.reviewKey))}>
          Remove suggestion<span className="sr-only">{` ${index + 1}`}</span>
        </button>
      </li>)}
    </ul>
    {invalid && <p className="text-sm text-zinc-700">Each product needs a name and a whole quantity from 1 to 100,000.</p>}
    {lines.length > remainingItems && <Notice message={`Your request has room for ${remainingItems} more lines. Remove suggestions before adding them.`} />}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={businessButton} disabled={disabled || lines.length > remainingItems || invalid}
        onClick={() => {
          onAdd(lines.map(({ reviewKey: _key, attachmentId: _id, originalName: _name, originalBrand: _brand, match: _match, ...item }) => item));
          onChange([]);
        }}>Add suggestions to draft</button>
      <button type="button" className={quietButton} disabled={disabled} onClick={() => onChange([])}>Keep attachments only</button>
    </div>
  </section>;
}
