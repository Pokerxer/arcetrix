'use client';

import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { businessFetch, downloadBusinessFile, errorMessage, organizationPath } from './business-api';
import type { Organization } from './business-types';
import { Notice, fieldClass, panel, quietButton } from './BusinessUI';

export default function OrganizationDocuments({ organization, onChange, onBusy, disabled }: {
  organization: Organization;
  onChange: (next: Organization) => void;
  onBusy: (busy: boolean) => void;
  disabled: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = `${organizationPath(organization._id)}/documents`;

  async function run(action: () => Promise<void>) {
    if (busy || disabled) return;
    setBusy(true);
    onBusy(true);
    setError('');
    try { await action(); } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); onBusy(false); }
  }

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Choose a verification document no larger than 2 MB.');
      return;
    }
    const body = new FormData();
    body.append('file', file);
    void run(async () => onChange(await businessFetch<Organization>(path, { method: 'POST', body })));
  }

  return <section className={panel}>
    <h2 className="text-lg font-semibold">Verification documents</h2>
    <p className="my-2 text-sm text-zinc-600">Add up to three PDF, PNG or JPEG files of 2 MB each. These are shared with the team reviewing your application.</p>
    {error && <Notice error message={error} />}
    <ul className="divide-y divide-zinc-200">
      {organization.documents?.map(file => <li key={file._id} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <span className="break-all text-sm">{file.name}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || disabled} className={quietButton} aria-label={`Download ${file.name}`} onClick={() => run(() => downloadBusinessFile(`${path}/${file._id}`, file.name))}>Download</button>
          <button type="button" disabled={busy || disabled} className={quietButton} aria-label={`Remove ${file.name}`} onClick={() => {
            if (window.confirm('Remove this verification document?')) void run(async () => onChange(await businessFetch<Organization>(`${path}/${file._id}`, { method: 'DELETE' })));
          }}>Remove</button>
        </div>
      </li>)}
    </ul>
    {(organization.documents?.length || 0) < 3 && <input type="file" aria-label="Upload a verification document" className={fieldClass} disabled={busy || disabled} accept="application/pdf,image/jpeg,image/png" onChange={upload} />}
    {busy && <p role="status" className="mt-2 text-sm">Processing document…</p>}
  </section>;
}
