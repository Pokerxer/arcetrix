'use client';

// app/shared/warehouses/warehouse-detail/index.tsx
// Orchestrator for the warehouse detail page — stock only (managers are
// assigned in /settings → Warehouses → Managers). Owns view state (search /
// status filter / view mode / sort — all mirrored into the URL query so a
// refresh or shared link restores the exact view) and the action modals
// (adjust, transfer, edit). Data lives in use-warehouse-detail.

import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import toast from 'react-hot-toast';
import { AnimatePresence } from 'framer-motion';
import {
  warehouseService,
  type WarehouseBatch,
  type WarehouseInput,
} from '@/services/warehouse.service';
import type { WarehouseStockRow } from '@/services/warehouseStock.service';
import WarehouseFormModal, {
  warehouseToForm,
} from '../warehouse-form-modal';
import {
  sizeIdOf,
  subProductIdOf,
} from '../warehouse-ref-helpers';
import {
  availOf,
  sortValueOf,
  statusOf,
  type SortKey,
} from './row-utils';
import {
  DEFAULT_PAGE_SIZE,
  filterStockRows,
  paginate,
  parsePage,
  parsePageSize,
  parseStatusFilter,
  type StatusFilter,
} from './stock-filters';
import StockPager from './stock-pager';
import { buildExportColumns } from './export-helpers';
import { useWarehouseDetail } from './use-warehouse-detail';
import DetailHeader from './detail-header';
import StatsCards from './stats-cards';
import StockToolbar, { type DetailView } from './stock-toolbar';
import StockCard from './stock-card';
import StockTable from './stock-table';
import ExportMenu from './export-menu';
import AdjustStockModal from './adjust-stock-modal';
import TransferStockModal from './transfer-stock-modal';
import SubProductInventoryDrawer from './subproduct-inventory-drawer';
import { GridSkeleton, TableSkeleton } from './skeletons';
import {
  EmptyState,
  ErrorState,
  FilteredEmptyState,
  NotFoundState,
} from './states';

type SortDir = 'asc' | 'desc';

const SORT_KEYS: SortKey[] = [
  'name',
  'size',
  'onHand',
  'reserved',
  'available',
  'status',
];

export default function WarehouseDetail({
  warehouseId,
}: {
  warehouseId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const token = (session?.user as { token?: string })?.token ?? '';

  // ── URL-synced view state (initialised once from the query string) ──
  const [view, setViewState] = useState<DetailView>(() =>
    searchParams.get('view') === 'table' ? 'table' : 'grid'
  );
  // Committed search chips (`?q=a&q=b`) + text still being typed (not in URL).
  const [terms, setTermsState] = useState<string[]>(() =>
    searchParams
      .getAll('q')
      .map((t) => t.trim())
      .filter(Boolean)
  );
  const [liveQuery, setLiveQueryState] = useState('');
  const [filter, setFilterState] = useState<StatusFilter>(() =>
    parseStatusFilter(searchParams.get('f'))
  );
  const [page, setPageState] = useState(() =>
    parsePage(searchParams.get('page'))
  );
  const [perPage, setPerPageState] = useState(() =>
    parsePageSize(searchParams.get('per'))
  );
  const [sortKey, setSortKeyState] = useState<SortKey | null>(() => {
    const v = searchParams.get('sort');
    return v && (SORT_KEYS as string[]).includes(v) ? (v as SortKey) : null;
  });
  const [sortDir, setSortDirState] = useState<SortDir>(() =>
    searchParams.get('dir') === 'desc' ? 'desc' : 'asc'
  );

  const syncUrl = useCallback(
    (patch: Record<string, string | string[] | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        params.delete(k);
        if (Array.isArray(v)) v.forEach((x) => params.append(k, x));
        else if (v !== null && v !== '') params.set(k, v);
      }
      const qs = params.toString();
      router.replace(qs ? `?${qs}` : '?', { scroll: false });
    },
    [router, searchParams]
  );

  const setView = useCallback(
    (v: DetailView) => {
      setViewState(v);
      syncUrl({ view: v === 'grid' ? null : v });
    },
    [syncUrl]
  );
  // Any change to what is shown sends the user back to page 1.
  const setTerms = useCallback(
    (next: string[]) => {
      setTermsState(next);
      setPageState(1);
      syncUrl({ q: next, page: null });
    },
    [syncUrl]
  );
  // The toolbar's debounce also fires with '' on mount — only a real change
  // may reset the page (otherwise a shared `?page=3` link would be lost).
  const liveQueryRef = useRef('');
  const setLiveQuery = useCallback((q: string) => {
    if (liveQueryRef.current === q) return;
    liveQueryRef.current = q;
    setLiveQueryState(q);
    setPageState(1);
  }, []);
  const setFilter = useCallback(
    (f: string) => {
      const next = parseStatusFilter(f);
      setFilterState(next);
      setPageState(1);
      syncUrl({ f: next, page: null });
    },
    [syncUrl]
  );
  const setPage = useCallback(
    (p: number) => {
      setPageState(p);
      syncUrl({ page: p > 1 ? String(p) : null });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [syncUrl]
  );
  const setPerPage = useCallback(
    (n: number) => {
      setPerPageState(n);
      setPageState(1);
      syncUrl({ per: n === DEFAULT_PAGE_SIZE ? null : String(n), page: null });
    },
    [syncUrl]
  );
  const clearFilters = useCallback(() => {
    setTermsState([]);
    liveQueryRef.current = '';
    setLiveQueryState('');
    setFilterState('');
    setPageState(1);
    syncUrl({ q: null, f: null, page: null });
  }, [syncUrl]);
  const toggleSort = useCallback(
    (k: SortKey) => {
      setPageState(1);
      if (sortKey === k && sortDir === 'asc') {
        setSortDirState('desc');
        syncUrl({ dir: 'desc', page: null });
      } else if (sortKey === k && sortDir === 'desc') {
        setSortKeyState(null);
        syncUrl({ sort: null, dir: null, page: null });
      } else {
        setSortKeyState(k);
        setSortDirState('asc');
        syncUrl({ sort: k, dir: null, page: null });
      }
    },
    [sortKey, sortDir, syncUrl]
  );

  // ── Data ──
  const {
    phase,
    errorMessage,
    warehouse,
    rows,
    lowStock,
    lastSales,
    stats,
    reload,
  } = useWarehouseDetail(warehouseId);

  // ── Batches (expanded row cache) ──
  const [expanded, setExpanded] = useState<string | null>(null);
  const [batchesByRow, setBatchesByRow] = useState<
    Record<string, WarehouseBatch[]>
  >({});
  const [batchLoading, setBatchLoading] = useState<string | null>(null);

  const toggleBatches = useCallback(
    async (r: WarehouseStockRow) => {
      if (expanded === r._id) {
        setExpanded(null);
        return;
      }
      setExpanded(r._id);
      if (batchesByRow[r._id]) return;
      const subProduct = subProductIdOf(r);
      const size = sizeIdOf(r);
      if (!subProduct || !size || !token) return;
      setBatchLoading(r._id);
      try {
        const res = await warehouseService.getBatches(warehouseId, token, {
          subProduct,
          size,
        });
        setBatchesByRow((prev) => ({ ...prev, [r._id]: res.data ?? [] }));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Failed to load batches');
        setExpanded((cur) => (cur === r._id ? null : cur));
      } finally {
        setBatchLoading((cur) => (cur === r._id ? null : cur));
      }
    },
    [expanded, batchesByRow, token, warehouseId]
  );

  // ── Action modals ──
  const [adjustRow, setAdjustRow] = useState<WarehouseStockRow | null>(null);
  const [viewRow, setViewRow] = useState<WarehouseStockRow | null>(null);
  const [transferRow, setTransferRow] = useState<WarehouseStockRow | null>(
    null
  );
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<WarehouseInput | null>(null);
  const [saving, setSaving] = useState(false);

  const openEdit = useCallback(() => {
    if (!warehouse) return;
    setForm(warehouseToForm(warehouse));
    setEditOpen(true);
  }, [warehouse]);

  const saveEdit = async () => {
    if (!warehouse || !form) return;
    if (!form.name.trim()) return toast.error('Name is required');
    setSaving(true);
    try {
      await warehouseService.updateWarehouse(warehouse._id, form, token);
      toast.success('Warehouse updated');
      setEditOpen(false);
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleActionDone = useCallback(async () => {
    setAdjustRow(null);
    setTransferRow(null);
    setViewRow(null);
    // Batch caches are stale after any quantity change.
    setBatchesByRow({});
    setExpanded(null);
    await reload();
  }, [reload]);

  // Opening an action modal from the drawer hands control over to the modal.
  const openFromDrawer = useCallback(
    (fn: (r: WarehouseStockRow) => void) => (r: WarehouseStockRow) => {
      setViewRow(null);
      fn(r);
    },
    []
  );

  // ── Derived rows ──
  const activeTerms = useMemo(
    () => (liveQuery.trim() ? [...terms, liveQuery] : terms),
    [terms, liveQuery]
  );
  // Human summary of the search, for the export context note.
  const searchSummary = activeTerms
    .map((t) => t.trim())
    .filter(Boolean)
    .join(', ');

  const filteredRows = useMemo(() => {
    const out = filterStockRows(rows, {
      terms: activeTerms,
      filter,
      lowStock,
    });
    if (sortKey) {
      const dir = sortDir === 'asc' ? 1 : -1;
      out.sort((a, b) => {
        const va = sortValueOf(a, sortKey, lowStock);
        const vb = sortValueOf(b, sortKey, lowStock);
        if (va < vb) return -1 * dir;
        if (va > vb) return 1 * dir;
        return 0;
      });
    }
    return out;
  }, [rows, activeTerms, filter, sortKey, sortDir, lowStock]);

  // Current page (clamped, so a search that shrinks results never strands
  // the user on an empty page). Totals + exports still cover ALL filtered rows.
  const pageSlice = useMemo(
    () => paginate(filteredRows, page, perPage),
    [filteredRows, page, perPage]
  );
  const pageRows = pageSlice.items;
  // Table footer sums only the visible page; the TotalsBar covers everything.
  const pageTotals = useMemo(
    () => ({
      onHand: pageRows.reduce((s, r) => s + r.currentQuantity, 0),
      reserved: pageRows.reduce((s, r) => s + r.reservedQuantity, 0),
      available: pageRows.reduce((s, r) => s + availOf(r), 0),
    }),
    [pageRows]
  );

  const totals = useMemo(
    () => ({
      onHand: filteredRows.reduce((s, r) => s + r.currentQuantity, 0),
      reserved: filteredRows.reduce((s, r) => s + r.reservedQuantity, 0),
      available: filteredRows.reduce((s, r) => s + availOf(r), 0),
    }),
    [filteredRows]
  );

  const exportColumns = useMemo(
    () => buildExportColumns(lowStock),
    [lowStock]
  );

  const lowOutCount = useMemo(
    () => rows.filter((r) => statusOf(r, lowStock) !== 'in_stock').length,
    [rows, lowStock]
  );

  // ── Render ──
  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-3 py-4 sm:px-4 sm:py-6">
      <DetailHeader
        warehouse={phase === 'ready' ? warehouse : null}
        loading={phase === 'loading'}
        onEdit={openEdit}
        onRefresh={reload}
        exportSlot={
          phase === 'ready' ? (
            <ExportMenu
              rows={filteredRows}
              warehouse={warehouse}
              warehouseId={warehouseId}
              filter={filter}
              search={searchSummary}
              columns={exportColumns}
              totals={totals}
            />
          ) : undefined
        }
      />

      {phase === 'not_found' ? (
        <NotFoundState />
      ) : phase === 'error' ? (
        <ErrorState message={errorMessage} onRetry={reload} />
      ) : (
        <>
          <StatsCards
            stats={{ ...stats, lowOut: lowOutCount }}
            activeFilter={filter}
            onFilterChange={setFilter}
          />

          <StockToolbar
            terms={terms}
            onTermsChange={setTerms}
            onLiveQueryChange={setLiveQuery}
            filter={filter}
            onFilterChange={setFilter}
            view={view}
            onViewChange={setView}
            shownCount={filteredRows.length}
            totalCount={rows.length}
          />

          {phase === 'loading' ? (
            view === 'grid' ? (
              <GridSkeleton />
            ) : (
              <TableSkeleton />
            )
          ) : filteredRows.length === 0 ? (
            rows.length === 0 ? (
              <EmptyState />
            ) : (
              <FilteredEmptyState
                onClearFilters={clearFilters}
              />
            )
          ) : view === 'grid' ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <AnimatePresence initial={false}>
                  {pageRows.map((r) => (
                    <StockCard
                      key={r._id}
                      r={r}
                      isOpen={expanded === r._id}
                      batchLoading={batchLoading === r._id}
                      batches={batchesByRow[r._id]}
                      onToggleBatches={toggleBatches}
                      onAdjust={setAdjustRow}
                      onTransfer={setTransferRow}
                      onView={setViewRow}
                      lowStock={lowStock}
                      lastSale={
                        lastSales
                          ? (lastSales[
                              `${subProductIdOf(r)}|${sizeIdOf(r)}`
                            ] ?? null)
                          : undefined
                      }
                    />
                  ))}
                </AnimatePresence>
              </div>
              <TotalsBar totals={totals} count={filteredRows.length} />
              <StockPager
                page={pageSlice.page}
                pageCount={pageSlice.pageCount}
                from={pageSlice.from}
                to={pageSlice.to}
                total={pageSlice.total}
                perPage={perPage}
                onPageChange={setPage}
                onPerPageChange={setPerPage}
              />
            </>
          ) : (
            <>
              <StockTable
                rows={pageRows}
                lowStock={lowStock}
                expandedId={expanded}
                batchLoadingId={batchLoading}
                batchesByRow={batchesByRow}
                sortKey={sortKey}
                sortDir={sortDir}
                totals={pageTotals}
                onSortToggle={toggleSort}
                onToggleBatches={toggleBatches}
                onAdjust={setAdjustRow}
                onTransfer={setTransferRow}
                onView={setViewRow}
              />
              <TotalsBar totals={totals} count={filteredRows.length} inline />
              <StockPager
                page={pageSlice.page}
                pageCount={pageSlice.pageCount}
                from={pageSlice.from}
                to={pageSlice.to}
                total={pageSlice.total}
                perPage={perPage}
                onPageChange={setPage}
                onPerPageChange={setPerPage}
              />
            </>
          )}
        </>
      )}

      {/* ── Modals ── */}
      {viewRow && (
        <SubProductInventoryDrawer
          warehouseId={warehouseId}
          row={viewRow}
          onClose={() => setViewRow(null)}
          onAdjust={openFromDrawer(setAdjustRow)}
          onTransfer={openFromDrawer(setTransferRow)}
        />
      )}
      {adjustRow && (
        <AdjustStockModal
          warehouseId={warehouseId}
          row={adjustRow}
          onClose={() => setAdjustRow(null)}
          onDone={handleActionDone}
        />
      )}
      {transferRow && (
        <TransferStockModal
          warehouseId={warehouseId}
          row={transferRow}
          onClose={() => setTransferRow(null)}
          onDone={handleActionDone}
        />
      )}
      {editOpen && form && (
        <WarehouseFormModal
          editing={warehouse}
          form={form}
          setForm={setForm}
          saving={saving}
          onClose={() => setEditOpen(false)}
          onSave={saveEdit}
        />
      )}
    </main>
  );
}

function TotalsBar({
  totals,
  count,
  inline = false,
}: {
  totals: { onHand: number; reserved: number; available: number };
  count: number;
  inline?: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-6 gap-y-1 rounded-2xl border border-[#ece4d6] bg-white px-5 py-3 text-sm shadow-sm ${
        inline ? '' : 'mt-4'
      }`}
    >
      <span className="mr-auto font-bold text-gray-700">
        Totals · {count} lines
      </span>
      <span className="text-gray-500">
        On hand{' '}
        <b className="tabular-nums text-gray-900">
          {totals.onHand.toLocaleString()}
        </b>
      </span>
      <span className="text-gray-500">
        Reserved{' '}
        <b className="tabular-nums text-gray-600">
          {totals.reserved.toLocaleString()}
        </b>
      </span>
      <span className="text-gray-500">
        Available{' '}
        <b className="tabular-nums text-[#b20202]">
          {totals.available.toLocaleString()}
        </b>
      </span>
    </div>
  );
}
