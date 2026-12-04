import { useId, useState } from 'react';
import { PiArrowSquareOut, PiCheck, PiMinus, PiPlus, PiTrash } from 'react-icons/pi';
import { businessButton, quietButton } from './BusinessUI';
import type { RequestItem } from './business-types';
import type { EditorItem } from './ProcurementItems';
import ProcurementThumbnail from './ProcurementThumbnail';

export interface CatalogueResult {
  _id: string;
  name: string;
  slug?: string;
  brand?: string | { name?: string };
  volume?: number;
  volumeMl?: number;
  primaryImage?: { url?: string; resourceType?: string };
  images?: { url: string; isPrimary?: boolean; resourceType?: string }[];
  sizeVariants?: string[];
  shoppingOffer?: { sizeName?: string };
  availability?: { status?: string };
}

const button = 'grid h-10 w-8 shrink-0 sm:w-10 place-items-center rounded-md hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#b20202] disabled:opacity-40';
const normalizeSize = (size?: string) => size?.trim().toLowerCase() ?? '';

export default function ProcurementCatalogueCard({ product, lines, onAdd, onChange, onRemove, disabled, atLimit }: {
  product: CatalogueResult;
  lines: EditorItem[];
  onAdd: (item: RequestItem) => void;
  onChange: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  disabled: boolean;
  atLimit: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const sizesId = useId();
  const brand = typeof product.brand === 'string' ? product.brand : product.brand?.name;
  const images = product.images?.filter(image => image.resourceType !== 'video');
  const image = (product.primaryImage?.resourceType !== 'video' ? product.primaryImage?.url : undefined) || images?.find(item => item.isPrimary)?.url || images?.[0]?.url;
  const sizes = [...new Map(
    [...(product.sizeVariants || []), product.shoppingOffer?.sizeName]
      .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
      .map(value => [normalizeSize(value), value.trim()]),
  ).values()];
  const volume = product.volumeMl || product.volume;
  const fallbackSize = volume && volume > 0 ? `${volume} ml` : '';
  const selected = lines.reduce((total, line) => total + line.quantity, 0);
  const stock = product.availability?.status;
  const statusBadge = stock === 'in_stock' ? 'In stock' : stock === 'out_of_stock' ? 'Available to source' : '';

  function action(size: string, sizeRow = false) {
    const name = size ? `${product.name} ${size}` : product.name;
    const unit = size.match(/^(can|keg|bottle)(?:[\s-]|\d)/i)?.[1].toLowerCase() || 'unit';
    const line = lines.find(line => (line.unit === unit || line.unit === 'bottle') && !line.packaging && !line.specifications && !line.allowAlternatives && normalizeSize(line.size) === normalizeSize(size));
    if (!line) {
      return <button type="button" aria-label={`Add ${name}`} className={`${businessButton} w-full max-sm:px-1.5`} disabled={disabled || atLimit}
        onClick={() => onAdd({ product: product._id, name: product.name, brand, image, size, quantity: 1, unit })}>
        <PiPlus aria-hidden /> {sizeRow ? 'Add size' : 'Add to request'}
      </button>;
    }
    return <div className="flex flex-wrap items-center gap-1">
      <div className="flex items-center rounded-lg border border-zinc-200">
        <button type="button" aria-label={`Decrease ${name}`} className={button} disabled={disabled || line.quantity <= 1}
          onClick={() => onChange(line.editorKey, Math.max(1, line.quantity - 1))}><PiMinus aria-hidden /></button>
        <input type="number" min={1} max={100000} step={1} inputMode="numeric" aria-label={`Quantity for ${name}`} disabled={disabled}
          value={line.quantity || ''} className="w-9 appearance-none sm:w-14 border-0 bg-transparent px-1 text-center text-base font-semibold focus:outline-2 focus:outline-[#b20202] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          onChange={event => {
            const quantity = Number(event.target.value);
            if (Number.isInteger(quantity) && quantity >= 0 && quantity <= 100000) onChange(line.editorKey, quantity);
          }}
          onBlur={() => { if (!line.quantity) onChange(line.editorKey, 1); }} />
        <button type="button" aria-label={`Increase ${name}`} className={button} disabled={disabled || line.quantity >= 100000}
          onClick={() => onChange(line.editorKey, line.quantity + 1)}><PiPlus aria-hidden /></button>
      </div>
      <button type="button" aria-label={`Remove ${name} from request`} className={`${button} text-zinc-500 hover:text-[#b20202]`} disabled={disabled}
        onClick={() => onRemove(line.editorKey)}><PiTrash aria-hidden /></button>
    </div>;
  }

  return <li className={`min-w-0 overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-sm ${selected ? 'border-[#b20202]/50 ring-1 ring-[#b20202]/10' : 'border-zinc-200'}`}>
    <article aria-label={product.name} className="flex h-full flex-col">
      <div className="relative">
        <ProcurementThumbnail src={image} name={product.name} variant="catalogue" />
        {statusBadge && <span className={`absolute left-2 top-2 rounded-md bg-white px-1.5 py-1 text-[11px] font-semibold sm:px-2 sm:text-xs ${stock === 'in_stock' ? 'text-emerald-700' : 'text-zinc-700'}`}>{statusBadge}</span>}
        {selected > 0 && <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-[#b20202] px-1.5 py-1 text-[11px] font-semibold sm:px-2 sm:text-xs text-white"><PiCheck aria-hidden /> {selected} in request</span>}
      </div>
      <div className="flex flex-1 flex-col p-2 sm:p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 min-h-10 break-words text-sm font-semibold leading-5 text-zinc-950" title={product.name}>{product.name}</h3>
          {product.slug && <a href={`/product/${encodeURIComponent(product.slug)}`} target="_blank" rel="noreferrer"
            aria-label={`Open ${product.name} details in a new tab`} className="grid size-7 shrink-0 sm:size-9 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-[#b20202]"><PiArrowSquareOut aria-hidden /></a>}
        </div>
        {brand && <p className="mt-1 truncate text-xs text-zinc-600">{brand}</p>}
        <div className="mt-auto pt-3">
          {sizes.length ? <>
            <button type="button" aria-expanded={expanded} aria-controls={sizesId} className={`${quietButton} w-full max-sm:px-1.5`} onClick={() => setExpanded(value => !value)}>
              {expanded ? 'Hide sizes' : `Choose size · ${sizes.length}`}
            </button>
            <div id={sizesId} hidden={!expanded} className="mt-3 divide-y divide-zinc-200 border-t border-zinc-200">
              {sizes.map(size => <div key={size} className="space-y-2 py-3 last:pb-0">
                <p className="text-sm font-semibold text-zinc-800">{size}</p>
                {action(size, true)}
              </div>)}
            </div>
          </> : <>
            {fallbackSize && <p className="mb-2 text-xs text-zinc-600">{fallbackSize}</p>}
            {action(fallbackSize)}
          </>}
        </div>
      </div>
    </article>
  </li>;
}
