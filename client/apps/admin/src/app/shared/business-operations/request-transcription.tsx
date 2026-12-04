'use client';

import { useState } from 'react';
import { useBusinessAction, useBusinessResource } from './business-api';
import { buttonClass, Feedback, Field, inputClass, panel, primary } from './ui';

export default function RequestTranscription({ path, call, reload }: {
  path: string;
  call: ReturnType<typeof useBusinessResource>['call'];
  reload: () => void;
}) {
  const action = useBusinessAction();
  const [rows, setRows] = useState(['initial']);
  return <form className={`${panel} space-y-4`} onSubmit={(event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (id: string, name: string) => String(data.get(`${id}:${name}`) || '').trim();
    void action.perform(async () => {
      await call(path, 'PATCH', {
        items: rows.map((id) => ({
          name: read(id, 'name'), brand: read(id, 'brand'), size: read(id, 'size'),
          quantity: Number(read(id, 'quantity')), unit: read(id, 'unit'),
          packaging: read(id, 'packaging'), specifications: read(id, 'specifications'),
        })),
      });
      reload();
    }, 'Request items saved.');
  }}>
    <h2 className="text-lg font-semibold">Transcribe the uploaded list</h2>
    <p className="text-sm text-gray-600">Enter the requested products and quantities from the customer’s attachment.</p>
    {rows.map((id, index) => <fieldset className="grid gap-3 rounded-lg border border-muted p-4 sm:grid-cols-2 lg:grid-cols-3" key={id}>
      <legend className="px-2 text-sm font-semibold">Product {index + 1}</legend>
      <Field label="Product name"><input name={`${id}:name`} className={inputClass} maxLength={200} required /></Field>
      <Field label="Brand"><input name={`${id}:brand`} className={inputClass} maxLength={120} /></Field>
      <Field label="Size"><input name={`${id}:size`} className={inputClass} maxLength={100} /></Field>
      <Field label="Quantity"><input name={`${id}:quantity`} className={inputClass} type="number" min="1" max="100000" required /></Field>
      <Field label="Unit"><select name={`${id}:unit`} className={inputClass} required>
        <option value="">Select unit</option>
        {['bottles', 'packs', 'cartons', 'cases', 'crates', 'units'].map((unit) => <option key={unit}>{unit}</option>)}
      </select></Field>
      <Field label="Packaging"><input name={`${id}:packaging`} className={inputClass} maxLength={100} /></Field>
      <div className="sm:col-span-2"><Field label="Specifications"><input name={`${id}:specifications`} className={inputClass} maxLength={1000} /></Field></div>
      <button type="button" className={`${buttonClass} self-end`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((key) => key !== id))}>Remove product</button>
    </fieldset>)}
    <Feedback error={action.failure} />
    {action.notice && <p role="status" className="text-sm">{action.notice}</p>}
    <div className="flex flex-wrap gap-3">
      <button type="button" className={buttonClass} disabled={rows.length >= 200} onClick={() => setRows([...rows, crypto.randomUUID()])}>Add product</button>
      <button type="submit" className={primary} disabled={action.working}>{action.working ? 'Saving…' : 'Save requested items'}</button>
    </div>
  </form>;
}
