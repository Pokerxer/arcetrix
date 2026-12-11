'use client';

import { useRef, useState } from 'react';
import { PiFunnel, PiMagnifyingGlass } from 'react-icons/pi';
import { queueLink, queueTab } from './queue-view';
import { requestStageTabs, stageCount, type RequestQueueFilter, type StageCounts } from './request-queue-logic';
import { requestStatuses } from './records';
import { buttonClass, Field, inputClass, label } from './ui';

export default function RequestQueueFilters({ filter, counts, change, clear }: {
  filter: RequestQueueFilter;
  counts?: StageCounts;
  change: (next: RequestQueueFilter) => void;
  clear: () => void;
}) {
  const [search, setSearch] = useState(filter.q);
  const [expanded, setExpanded] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const selectStage = (stage: string) => change({ ...filter, stage, status: '', page: 1 });
  const activeFilters = [filter.status && `Status · ${label(filter.status)}`, filter.recurring && 'Recurring supply only'].filter(Boolean);
  const canClear = Boolean(filter.q || filter.stage || activeFilters.length || search);

  return <div className="mb-5 min-w-0 rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-50">
    <div className="border-b border-gray-200 px-4 py-3 dark:border-gray-800 lg:hidden">
      <Field label="Request stage">
        <select className={inputClass} value={filter.status ? 'exact' : filter.stage} onChange={event => selectStage(event.target.value)}>
          {filter.status && <option value="exact" disabled>Exact status</option>}
          {requestStageTabs.map(([value, caption]) => {
            const count = stageCount(counts, value);
            return <option key={value} value={value}>{caption}{count === undefined ? '' : ` (${count})`}</option>;
          })}
        </select>
      </Field>
    </div>
    <div className="hidden flex-wrap gap-x-1 border-b border-gray-200 px-2 dark:border-gray-800 lg:flex" role="group" aria-label="Request stages">
      {requestStageTabs.map(([value, caption]) => {
        const count = stageCount(counts, value);
        return <button key={value} type="button" className={queueTab} aria-pressed={!filter.status && value === filter.stage}
          onClick={() => selectStage(value)}>
          {caption}
          {count !== undefined && <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-gray-700 dark:bg-gray-200">{count}</span>}
        </button>;
      })}
    </div>
    <div className="space-y-3 p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <form role="search" className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-64" onSubmit={event => {
          event.preventDefault();
          const q = search.trim();
          setSearch(q);
          change({ ...filter, q, page: 1 });
        }}>
          <input ref={searchField} aria-label="Search requests" className={`${inputClass} mt-0 min-w-0 flex-1`} type="search" value={search} maxLength={80}
            placeholder="Request, product or business" onChange={event => setSearch(event.target.value)} />
          <button className={`${buttonClass} shrink-0`} type="submit"><PiMagnifyingGlass aria-hidden /> Search</button>
        </form>
        <button type="button" className={buttonClass} aria-expanded={expanded} aria-controls="request-advanced-filters"
          onClick={() => setExpanded(open => !open)}>
          <PiFunnel aria-hidden /> Filters{activeFilters.length > 0 && ` (${activeFilters.length})`}
        </button>
        {canClear && <button type="button" className={`min-h-11 px-2 text-sm ${queueLink}`} onClick={() => {
          setSearch('');
          clear();
          searchField.current?.focus();
        }}>Clear filters</button>}
      </div>
      <div id="request-advanced-filters" hidden={!expanded}>
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3 border-t border-gray-100 pt-3 dark:border-gray-800">
          <div className="min-w-0 flex-1 basis-48 sm:max-w-xs"><Field label="Exact status">
            <select className={inputClass} value={filter.status} aria-describedby={filter.stage ? 'request-exact-status-help' : undefined}
              onChange={event => change({ ...filter, status: event.target.value, stage: '', page: 1 })}>
              <option value="">{filter.stage ? 'Any status in this stage' : 'Any status'}</option>
              {requestStatuses.map(status => <option value={status} key={status}>{label(status)}</option>)}
            </select>
          </Field></div>
          <label className="inline-flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={filter.recurring} onChange={event => change({ ...filter, recurring: event.target.checked, page: 1 })} />
            Recurring supply only
          </label>
        </div>
        {filter.stage && <p id="request-exact-status-help" className="mt-2 text-xs text-gray-600">Choosing an exact status replaces the stage filter.</p>}
      </div>
      {!expanded && activeFilters.length > 0 && <ul aria-label="Applied filters" className="flex flex-wrap gap-2">
        {activeFilters.map(value => <li key={String(value)} className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-gray-200">{value}</li>)}
      </ul>}
    </div>
  </div>;
}
