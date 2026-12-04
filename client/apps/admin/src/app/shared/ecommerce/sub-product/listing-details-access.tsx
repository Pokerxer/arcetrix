'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button, Input, Textarea } from 'rizzui';
import { useAuthorization } from '@/hooks/use-authorization';

const endpoint = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'}/api/subproducts/listing-details`;
const pageSize = 20;
const fields = [
  { key: 'shortDescriptionOverride', label: 'Short description', max: 280, multiline: true },
  { key: 'descriptionOverride', label: 'Description', max: 5000, multiline: true },
  { key: 'metaTitle', label: 'Meta title', max: 60 },
  { key: 'metaDescription', label: 'Meta description', max: 160, multiline: true },
  { key: 'seoH1', label: 'Search heading', max: 100 },
] as const;

type DetailField = typeof fields[number]['key'];
type Details = Partial<Record<DetailField, string>>;
type Listing = Details & {
  _id: string;
  sku: string;
  product?: { name: string };
  quantities?: { warehouseId: string; warehouse: string; onHand: number; available: number }[];
};
type ListingPage = { listings: Listing[]; page: number; count: number; canEdit: boolean; canExportStock: boolean };

async function apiResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(result.message || 'Listing details are unavailable');
  }
  return (await response.json() as { data: T }).data;
}

export default function ListingDetailsAccess() {
  const { user, isLoading } = useAuthorization();
  const token = user?.token;
  const [data, setData] = useState<ListingPage>();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Listing>();
  const [notice, setNotice] = useState('');
  const [exporting, setExporting] = useState(false);

  async function exportStock() {
    if (!token || exporting) return;
    setExporting(true);
    setError('');
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'}/api/warehouses/stock/all?format=csv`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      if (!response.ok) await apiResponse(response);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'warehouse-stock.csv';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ search, page: String(page) });
    setData(undefined);
    setSelected(undefined);
    setError('');
    void (async () => {
      try {
        const response = await fetch(`${endpoint}?${params}`, {
          headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, cache: 'no-store',
        });
        const result = await apiResponse<ListingPage>(response);
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) setError((error as Error).message);
      }
    })();
    return () => controller.abort();
  }, [token, search, page, revision]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('');
    setSearch(query.trim());
    setPage(1);
  }

  return (
    <section className="space-y-4" aria-labelledby="listing-details-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="listing-details-heading" className="text-xl font-semibold">Listing Details</h1>
        {data?.canExportStock && <Button variant="outline" isLoading={exporting} onClick={exportStock}>Download warehouse stock</Button>}
      </div>
      <form className="flex max-w-xl flex-wrap items-end gap-2" onSubmit={submitSearch}>
        <Input label="Search by product name or SKU" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} className="flex-1" />
        <Button type="submit">Search</Button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700 dark:text-green-300">{notice}</p>}
      {(isLoading || (token && !data && !error)) && <p role="status" className="text-sm">Loading listings…</p>}
      {data?.listings.length === 0 && <p className="text-sm">No listings found.</p>}
      {data?.listings.map(listing => (
        <article key={listing._id} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold">{listing.product?.name ?? listing.sku}</h2>
              <p className="text-sm text-gray-500">{listing.sku}</p>
            </div>
            {data.canEdit && <Button size="sm" variant="outline" onClick={() => setSelected(listing)}>Edit details</Button>}
          </div>
          {listing.shortDescriptionOverride && <p className="mt-2 text-sm">{listing.shortDescriptionOverride}</p>}
          {!data.canEdit && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer">View details</summary>
              <dl className="mt-2 grid gap-2">
                {fields.map(field => (
                  <div key={field.key}>
                    <dt className="font-medium">{field.label}</dt>
                    <dd className="whitespace-pre-wrap">{listing[field.key] || '—'}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          {listing.quantities && listing.quantities.length > 0 && (
            <ul aria-label="Warehouse quantities" className="mt-2 space-y-1 text-sm">
              {listing.quantities.map(row => (
                <li key={row.warehouseId}>{row.warehouse} · {row.onHand} on hand · {row.available} available</li>
              ))}
            </ul>
          )}
          {token && selected?._id === listing._id && (
            <ListingDetailsForm key={listing._id} listing={selected} token={token} onCancel={() => setSelected(undefined)} onSaved={() => {
              setNotice('Listing details saved.');
              setRevision(value => value + 1);
            }} />
          )}
        </article>
      ))}
      {data && data.count > pageSize && (
        <nav aria-label="Listing pages" className="flex items-center gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button>
          <span className="text-sm">Page {data.page}</span>
          <Button variant="outline" disabled={data.page * pageSize >= data.count} onClick={() => setPage(value => value + 1)}>Next</Button>
        </nav>
      )}
    </section>
  );
}

function ListingDetailsForm({ listing, token, onCancel, onSaved }: {
  listing: Listing; token: string; onCancel: () => void; onSaved: () => void;
}) {
  const [changes, setChanges] = useState<Details>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !Object.keys(changes).length) return;
    setSaving(true);
    setError('');
    try {
      await apiResponse(await fetch(`${endpoint}/${listing._id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      }));
      onSaved();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="mt-4 space-y-3" onSubmit={save}>
      {fields.map(field => {
        const Control = 'multiline' in field ? Textarea : Input;
        return <Control key={field.key} label={field.label} maxLength={field.max} disabled={saving}
          value={changes[field.key] ?? listing[field.key] ?? ''}
          onChange={event => setChanges(current => ({ ...current, [field.key]: event.target.value }))} />;
      })}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" isLoading={saving} disabled={saving || !Object.keys(changes).length}>Save changes</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
