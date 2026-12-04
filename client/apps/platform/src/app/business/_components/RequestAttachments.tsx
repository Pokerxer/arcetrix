'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { PiCamera, PiClipboardText, PiUploadSimple } from 'react-icons/pi';
import ScanMatchReview, { type ScannedLine, type SuggestedItem } from './ScanMatchReview';
import { businessFetch, downloadBusinessFile, errorMessage, getBusinessFile, jsonOptions, requestPath } from './business-api';
import type { BusinessDocument, ProcurementRequest, RequestItem } from './business-types';
import { Notice, fieldClass, panel, quietButton } from './BusinessUI';

type AttachmentResult = { attachment: BusinessDocument; items: SuggestedItem[]; catalogueMatchUnavailable?: boolean };

export default function RequestAttachments({ organizationId, draft, ensureDraft, onBusy, onAttach, onRemove, onAddItems, disabled, remainingItems, suggestions, setSuggestions }: {
  organizationId: string;
  draft?: ProcurementRequest;
  ensureDraft: () => Promise<ProcurementRequest>;
  onBusy: (busy: boolean) => void;
  onAttach: (file: BusinessDocument) => void;
  onRemove: (id: string) => void;
  onAddItems: (items: RequestItem[]) => void;
  disabled: boolean;
  remainingItems: number;
  suggestions: ScannedLine[];
  setSuggestions: Dispatch<SetStateAction<ScannedLine[]>>;
}) {
  const [loading, setLoading] = useState('');
  const [mode, setMode] = useState<'upload' | 'camera' | 'paste'>('upload');
  const [dragging, setDragging] = useState(false);
  const working = useRef(false);
  const [pasted, setPasted] = useState('');
  const [preview, setPreview] = useState<{ url: string; file: BusinessDocument }>();
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  const [message, setMessage] = useState<{ message: string; error?: boolean }>();
  const path = (id: string) => `${requestPath(organizationId, id)}/attachments`;
  const files = draft?.attachments || [];

  function reviewScan({ attachment, items, catalogueMatchUnavailable }: AttachmentResult) {
    setSuggestions(current => [
      ...current.filter(item => item.attachmentId !== attachment._id),
      ...items.map((item, row) => ({
        ...item, reviewKey: `${attachment._id}-${row}`, attachmentId: attachment._id, originalName: item.name, originalBrand: item.brand,
      })),
    ]);
    if (!items.length) setMessage({ message: 'No products were extracted. The attached list can be reviewed by the procurement team.' });
    else if (catalogueMatchUnavailable) setMessage({ message: 'Catalogue matching is temporarily unavailable. You can review the extracted products or try scanning again later.' });
  }

  async function scanAgain(file: BusinessDocument) {
    if (!draft || working.current || disabled) return;
    working.current = true;
    onBusy(true);
    setLoading(`Scanning ${file.name}…`);
    setMessage(undefined);
    try {
      const result = await businessFetch<AttachmentResult>(`${path(draft._id)}/${file._id}/scan`, { method: 'POST' });
      reviewScan(result);
    } catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
    finally { setLoading(''); working.current = false; onBusy(false); }
  }

  async function processUploads(selected: File[], text?: string) {
    if (working.current || disabled || (!selected.length && !text)) return;
    const room = 3 - files.length;
    if (Math.max(selected.length, Number(Boolean(text))) > room || selected.some(file => file.size > 4 * 1024 * 1024)) {
      setMessage({ message: 'Add up to three attachments, with each file no larger than 4 MB.', error: true });
      return;
    }
    working.current = true;
    onBusy(true);
    setLoading('Preparing attachments…');
    setMessage(undefined);
    try {
      const saved = await ensureDraft();
      const work = text ? [null] : selected;
      for (const [index, file] of work.entries()) {
        setLoading(`Processing attachment ${index + 1} of ${work.length}…`);
        const form = new FormData();
        if (file) form.append('file', file);
        const result = await businessFetch<AttachmentResult>(
          `${path(saved._id)}${file ? '' : '/text'}`,
          file ? { method: 'POST', body: form } : jsonOptions('POST', { text }),
        );
        onAttach(result.attachment);
        reviewScan(result);
      }
      if (text) setPasted('');
    } catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
    finally { setLoading(''); working.current = false; onBusy(false); }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    void processUploads(files);
  }

  async function download(file: BusinessDocument) {
    if (!draft) return;
    try { await downloadBusinessFile(`${path(draft._id)}/${file._id}`, file.name); }
    catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
  }

  async function remove(file: BusinessDocument) {
    if (!draft || working.current) return;
    working.current = true;
    setLoading('Removing attachment…');
    onBusy(true);
    setMessage(undefined);
    try {
      await businessFetch(`${path(draft._id)}/${file._id}`, { method: 'DELETE' });
      onRemove(file._id);
      if (preview?.file._id === file._id) setPreview(undefined);
      setSuggestions(current => current.filter(item => item.attachmentId !== file._id));
    } catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
    finally { setLoading(''); working.current = false; onBusy(false); }
  }

  return <section id="procurement-upload" className={`${panel} scroll-mt-24 space-y-4`}>
    <h2 id="request-attachments" tabIndex={-1} className="scroll-mt-36 text-lg font-semibold">Scan &amp; Match</h2>
    <p className="text-sm text-neutral-600">Scan a shopping list or product photo and review matches against the DrinksHarbour catalogue.</p>
    {message && <Notice {...message} />}
    {files.length > 0 && <ul className="space-y-2">{files.map(file => <li key={file._id} className="flex flex-wrap items-center gap-2">
      <button type="button" className="break-all text-left font-semibold text-[#b20202] underline underline-offset-4" onClick={() => download(file)}>Download {file.name}</button>
      {(file.contentType.startsWith('image/') || file.contentType === 'application/pdf') && <button type="button" className={quietButton} disabled={Boolean(loading)} onClick={async () => {
        if (!draft) return;
        try { setPreview({ url: URL.createObjectURL(await getBusinessFile(`${path(draft._id)}/${file._id}`)), file }); }
        catch (cause) { setMessage({ message: errorMessage(cause), error: true }); }
      }}>Preview<span className="sr-only"> {file.name}</span></button>}
      <button type="button" className={quietButton} disabled={disabled || Boolean(loading) || suggestions.some(item => item.attachmentId === file._id)}
        aria-label={`Scan ${file.name} again`} onClick={() => void scanAgain(file)}>Scan again</button>
      <button type="button" className={quietButton} disabled={disabled || Boolean(loading)} aria-label={`Remove ${file.name}`} onClick={() => void remove(file)}>Remove</button>
    </li>)}</ul>}
    {preview && <div className="space-y-2 rounded-lg border border-neutral-200 p-3">
      <button type="button" className={quietButton} onClick={() => setPreview(undefined)}>Close preview</button>
      {preview.file.contentType.startsWith('image/')
        ? <img src={preview.url} alt={preview.file.name} className="max-h-80 w-full object-contain" />
        : <iframe sandbox="" title={preview.file.name} src={preview.url} className="h-72 w-full rounded border border-neutral-200" />}
    </div>}
    {files.length < 3 && <>
      <div role="group" aria-label="Scan input" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={mode === 'upload'} className={`${quietButton} aria-pressed:border-[#b20202] aria-pressed:bg-red-50`} disabled={Boolean(loading) || disabled} onClick={() => setMode('upload')}><PiUploadSimple aria-hidden /> Upload</button>
        <button type="button" aria-pressed={mode === 'camera'} className={`${quietButton} aria-pressed:border-[#b20202] aria-pressed:bg-red-50`} disabled={Boolean(loading) || disabled} onClick={() => setMode('camera')}><PiCamera aria-hidden /> Camera</button>
        <button type="button" aria-pressed={mode === 'paste'} className={`${quietButton} aria-pressed:border-[#b20202] aria-pressed:bg-red-50`} disabled={Boolean(loading) || disabled} onClick={() => setMode('paste')}><PiClipboardText aria-hidden /> Paste</button>
      </div>
      {mode === 'upload' && <div
        className={`rounded-lg border-2 border-dashed p-4 ${dragging ? 'border-[#b20202] bg-red-50' : 'border-zinc-300 bg-zinc-50'}`}
        onDragOver={event => {
          if (!Array.from(event.dataTransfer.types).includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = working.current || disabled ? 'none' : 'copy';
          if (!working.current && !disabled) setDragging(true);
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
        }}
        onDrop={event => {
          if (!Array.from(event.dataTransfer.types).includes('Files') && !event.dataTransfer.files.length) return;
          event.preventDefault();
          setDragging(false);
          void processUploads(Array.from(event.dataTransfer.files));
        }}>
        <label className="block min-w-0 text-sm font-semibold">Drag files here or choose files
          <input type="file" multiple aria-label="Upload procurement list" className={fieldClass} disabled={disabled || Boolean(loading)} accept=".csv,.xlsx,.xls,.docx,.pdf,.png,.jpg,.jpeg,.webp" onChange={upload} />
        </label>
        <p className="mt-2 text-xs text-zinc-600">CSV, Excel, Word (.docx), PDF or photos. Up to 3 attachments, 4 MB each.</p>
      </div>}
      {mode === 'camera' && <label className="block min-w-0 text-sm font-semibold">Photograph a list or product
        <input type="file" aria-label="Take a photo of a list or product" className={fieldClass} disabled={disabled || Boolean(loading)} accept="image/jpeg,image/png,image/webp" capture="environment" onChange={upload} />
      </label>}
      {mode === 'paste' && <div className="space-y-2">
        <label className="block text-sm font-semibold">Paste a list
          <textarea className={fieldClass} rows={4} value={pasted} maxLength={24000} disabled={disabled || Boolean(loading)} onChange={event => setPasted(event.target.value)} placeholder="Example: 12 bottles of tonic water, 200 ml" />
        </label>
        <button type="button" className={quietButton} disabled={disabled || Boolean(loading) || !pasted.trim()} onClick={() => void processUploads([], pasted.trim())}>Read pasted list</button>
      </div>}
    </>}
    {files.length >= 3 && <p className="text-sm text-zinc-600">This request has 3 attachments. Remove one to add another.</p>}
    {loading && <p role="status" className="text-sm">{loading}</p>}
    {suggestions.length > 0 && <ScanMatchReview lines={suggestions} onChange={setSuggestions} onAdd={onAddItems}
      remainingItems={remainingItems} disabled={disabled || Boolean(loading)} />}
  </section>;
}
