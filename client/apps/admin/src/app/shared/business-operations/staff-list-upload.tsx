'use client';

import { useSession } from 'next-auth/react';
import { useRef, useState } from 'react';
import { PiMagicWand, PiPaperPlaneTilt, PiUpload } from 'react-icons/pi';
import { useBusinessAction } from './business-api';
import { buttonClass, Feedback, Field, inputClass, panel, primary } from './ui';

const origin = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

type Candidate = { product: string; name: string; brand?: string };
type Match = { status?: string; candidates?: Candidate[] };
type Suggestion = {
  name: string; quantity?: number; unit?: string; size?: string; packaging?: string;
  brand?: string; product?: string; match?: Match; reviewKey: string; originalName: string; originalBrand?: string;
};

const matchLabels: Record<string, string> = {
  exact: 'Exact match found', possible: 'Possible matches', external: 'External sourcing',
};

/** Scan & match for staff intake: upload the supplier's list (or paste it),
 *  review the extracted suggestions with catalogue matches, and append the
 *  approved rows as request lines for sourcing. */
export default function StaffListUpload({ path, call, reload }: {
  path: string;
  call: <T>(path: string, method?: string, body?: unknown) => Promise<{ data: T }>;
  reload: () => void;
}) {
  const action = useBusinessAction();
  const { data: session } = useSession();
  const fileInput = useRef<HTMLInputElement>(null);
  const [scanned, setScanned] = useState<Suggestion[]>([]);
  const [pasted, setPasted] = useState('');
  const [showPaste, setShowPaste] = useState(false);

  function toRows(rows: unknown): Suggestion[] {
    if (!Array.isArray(rows)) return [];
    return rows.map(row => {
      const suggestion = row as Suggestion;
      return { ...suggestion, reviewKey: crypto.randomUUID(), originalName: suggestion.name, originalBrand: suggestion.brand };
    });
  }

  async function upload(file: File) {
    const token = (session?.user as { token?: string } | undefined)?.token;
    void action.perform(async () => {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(`${origin}/api/business${path}/attachments`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}` }, body, cache: 'no-store',
      });
      const payload = await response.json().catch(() => null) as { success?: boolean; message?: string; data?: { items?: unknown } } | null;
      if (!response.ok || !payload?.success) throw new Error(payload?.message || 'The list could not be uploaded.');
      setScanned(toRows(payload.data?.items));
    }, 'List uploaded — review the extracted products.');
  }

  function extractText() {
    if (!pasted.trim()) return;
    void action.perform(async () => {
      const { data } = await call<{ items?: unknown }>(`${path}/attachments/text`, 'POST', { text: pasted });
      setScanned(toRows(data?.items));
      setPasted('');
      setShowPaste(false);
    }, '');
  }

  function update(key: string, changes: Partial<Suggestion>) {
    setScanned(rows => rows.map(row => row.reviewKey === key ? { ...row, ...changes } : row));
  }

  function addSelected() {
    void action.perform(async () => {
      await call(`${path}/items`, 'POST', {
        items: scanned.map(row => ({
          name: row.name, quantity: Number(row.quantity), unit: row.unit || 'unit',
          ...(row.size && { size: row.size }), ...(row.packaging && { packaging: row.packaging }),
          ...(row.product && { product: row.product }), allowAlternatives: true,
        })),
      });
      setScanned([]);
      reload();
    }, 'Product lines added.');
  }

  const invalid = scanned.some(row => !row.name.trim() || !Number.isInteger(row.quantity ?? NaN) || (row.quantity ?? 0) < 1 || (row.quantity ?? 0) > 100000);

  return <section className={`${panel} space-y-4`} aria-labelledby="staff-scan-heading">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 id="staff-scan-heading" className="text-lg font-semibold">Scan &amp; match</h2>
        <p className="mt-1 text-sm text-gray-600">Upload the supplier's list or paste it — extracted products are matched against the catalogue for sourcing.</p>
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} onClick={() => fileInput.current?.click()}>
        <PiUpload aria-hidden /> Upload list
      </button>
      <button type="button" className={buttonClass} onClick={() => setShowPaste(open => !open)}>
        <PiPaperPlaneTilt aria-hidden /> Paste text
      </button>
      <input ref={fileInput} type="file" className="hidden" accept=".pdf,.csv,.xls,.xlsx,image/*"
        onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); event.currentTarget.value = ''; }} />
    </div>
    {showPaste && <div className="space-y-2">
      <textarea className={`${inputClass} min-h-24`} rows={4} value={pasted} maxLength={20000}
        placeholder="Paste the supplier list — one product per line" onChange={event => setPasted(event.target.value)} />
      <button type="button" className={buttonClass} disabled={!pasted.trim() || action.working} onClick={extractText}>
        <PiMagicWand aria-hidden /> Extract products
      </button>
    </div>}
    {!!scanned.length && <div className="space-y-3">
      <p className="text-sm text-gray-600">Check the quantities and choose a catalogue match or keep the requested product for sourcing.</p>
      {scanned.map((row, index) => <div key={row.reviewKey} className="space-y-3 rounded-lg border border-muted p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="min-w-0 break-words font-semibold">{row.originalName}</p>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${row.product ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-50 text-gray-700'}`}>
            {row.product ? 'Catalogue product selected' : row.match ? matchLabels[row.match.status || ''] || 'Review product' : 'Review product'}
          </span>
        </div>
        {!!row.match?.candidates?.length && <select className={inputClass} aria-label={`Catalogue match for ${row.originalName}`} value={row.product || ''}
          onChange={event => {
            const candidate = row.match?.candidates?.find(entry => entry.product === event.target.value);
            update(row.reviewKey, { product: candidate?.product, name: candidate?.name ?? row.originalName, brand: candidate ? candidate.brand : row.originalBrand });
          }}>
          <option value="">Keep for external sourcing</option>
          {row.match.candidates.map(candidate => <option key={candidate.product} value={candidate.product}>{candidate.name}</option>)}
        </select>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
          <div className="col-span-2 min-w-0 sm:col-span-1"><Field label="Product">
            <input className={inputClass} maxLength={200} disabled={Boolean(row.product)} value={row.name}
              aria-label={`Product name ${index + 1}`} onChange={event => update(row.reviewKey, { name: event.target.value })} />
          </Field></div>
          <Field label="Quantity"><input className={inputClass} type="number" min="1" max="100000" step="1"
            value={row.quantity ?? ''} aria-label={`Quantity ${index + 1}`} onChange={event => update(row.reviewKey, { quantity: Number(event.target.value) })} /></Field>
          <Field label="Unit"><input className={inputClass} maxLength={40} value={row.unit || ''} aria-label={`Unit ${index + 1}`}
            onChange={event => update(row.reviewKey, { unit: event.target.value })} /></Field>
          <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-3">
            <Field label="Size"><input className={inputClass} maxLength={100} value={row.size || ''} aria-label={`Size ${index + 1}`}
              onChange={event => update(row.reviewKey, { size: event.target.value })} /></Field>
            <Field label="Packaging"><input className={inputClass} maxLength={100} value={row.packaging || ''} aria-label={`Packaging ${index + 1}`}
              onChange={event => update(row.reviewKey, { packaging: event.target.value })} /></Field>
          </div>
        </div>
        <button type="button" className={buttonClass} aria-label={`Remove suggestion ${index + 1}`}
          onClick={() => setScanned(rows => rows.filter(entry => entry.reviewKey !== row.reviewKey))}>Remove suggestion</button>
      </div>)}
      {invalid && <p className="text-sm text-gray-700">Each product needs a name and a whole quantity from 1 to 100,000.</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={primary} disabled={action.working || !scanned.length || invalid}
          onClick={addSelected}>
          Add {scanned.length || ''} product{scanned.length === 1 ? '' : 's'} to request
        </button>
        <button type="button" className={buttonClass} onClick={() => setScanned([])}>Keep attachments only</button>
      </div>
    </div>}
    <Feedback error={action.failure} />
    {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
  </section>;
}
