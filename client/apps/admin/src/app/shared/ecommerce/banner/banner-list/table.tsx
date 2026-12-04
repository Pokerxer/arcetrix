// @ts-nocheck
'use client';

/**
 * Banners list — data container.
 *
 * Server-backed behaviour (GET /api/banners):
 * - status stat cards double as server filters (?status=)
 * - search is debounced and executed server-side (?search=) — the old version
 *   fired a request per keystroke AND re-filtered the same page client-side
 * - pagination is server-driven via ServerPagination (?page=&limit=)
 * - below `md` the TanStack table is replaced by BannerMobileCards
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSession } from 'next-auth/react';
import Table from '@core/components/table';
import { useTanStackTable } from '@core/components/table/custom/use-TanStack-Table';
import { bannersListColumns } from './columns';
import type { BannerListItem } from './columns';
import type { TableClassNameProps } from '@core/components/table/table-types';
import cn from '@core/utils/class-names';
import { bannerService } from '@/services/banner.service';
import { BANNER_PLACEMENT_OPTIONS } from '@/types/banner.types';
import { Text, Button } from 'rizzui';
import {
  PiArrowsClockwiseBold,
  PiWarningBold,
  PiCheckCircleBold,
  PiXCircleBold,
  PiPauseBold,
  PiArrowsClockwise,
  PiPlusBold,
} from 'react-icons/pi';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { routes } from '@/config/routes';
import StatsHeader from './stats-header';
import ServerPagination from './server-pagination';
import BannerMobileCards from './mobile-cards';
import BannerHero from '../banner-hero';

const SEARCH_DEBOUNCE_MS = 400;

interface BannersTableProps extends TableClassNameProps {
  pageSize?: number;
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: i * 0.07 }}
          className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
        >
          <div className="h-12 w-16 flex-shrink-0 animate-pulse rounded-lg bg-gray-200" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200" />
            <div className="h-3 w-1/4 animate-pulse rounded bg-gray-100" />
          </div>
          <div className="h-6 w-20 animate-pulse rounded-full bg-gray-200" />
          <div className="h-8 w-8 animate-pulse rounded-xl bg-gray-100" />
        </motion.div>
      ))}
    </div>
  );
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="rounded-3xl border border-red-200 bg-white p-12 text-center"
    >
      <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-red-100">
        <PiWarningBold className="h-12 w-12 text-red-500" />
      </div>
      <Text className="mb-2 text-xl font-bold text-red-600">
        Something went wrong
      </Text>
      <Text className="mb-8 text-gray-500">{message}</Text>
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onRetry}
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-500 to-red-600 px-8 py-3 font-semibold text-white shadow-lg"
      >
        <PiArrowsClockwiseBold className="h-5 w-5" />
        Try Again
      </motion.button>
    </motion.div>
  );
}

export default function BannersTable({
  pageSize = 20,
  className,
}: BannersTableProps) {
  const { data: session, status: sessionStatus } = useSession();
  const token = session?.token || session?.user?.token || '';

  const [banners, setBanners] = useState<BannerListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [placementFilter, setPlacementFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  // Debounced mirror of searchInput — only this triggers a refetch.
  const [searchQuery, setSearchQuery] = useState('');
  const [serverStats, setServerStats] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [pageSizeState, setPageSizeState] = useState(pageSize);
  const [totalResults, setTotalResults] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const refresh = useCallback(() => setRefreshVersion(version => version + 1), []);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce the raw search input.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSearchQuery(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchInput]);

  useEffect(() => {
    if (sessionStatus !== 'authenticated' || !token) return;
    let current = true;

    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const params = {
          page,
          limit: pageSizeState,
          sortBy: 'displayOrder',
          order: 'asc',
          ...(statusFilter && { status: statusFilter }),
          ...(placementFilter && { placement: placementFilter }),
          ...(searchQuery && { search: searchQuery }),
        };
        const response = await bannerService.getBanners(token, params);
        if (!current) return;
        if (!response?.success) throw new Error(response?.message || 'Failed to load banners');

        const data = response.data || {};
        const total = data.pagination?.totalResults ?? data.pagination?.total ?? 0;
        const totalPages = data.pagination?.totalPages || Math.ceil(total / pageSizeState) || 1;
        setBanners(Array.isArray(data.banners) ? data.banners : []);
        setServerStats(data.stats || null);
        setTotalResults(total);
        if (page > totalPages) setPage(totalPages);
      } catch (err) {
        if (!current) return;
        setError(err instanceof Error ? err.message : 'Failed to load banners');
        setBanners([]);
      } finally {
        if (current) setIsLoading(false);
      }
    }

    void load();
    return () => { current = false; };
  }, [token, sessionStatus, page, pageSizeState, statusFilter, placementFilter, searchQuery, refreshVersion]);

  const handleStatusFilterChange = useCallback((filter: string) => {
    setStatusFilter(filter);
    setPage(1);
  }, []);

  const handlePageSizeChange = useCallback((size: number) => {
    setPageSizeState(size);
    setPage(1);
  }, []);

  // Server-side aggregate stats; fall back to current-page counts.
  const stats = useMemo(() => {
    if (serverStats) {
      return {
        total: serverStats.total || totalResults || banners.length,
        active: serverStats.active || 0,
        scheduled: serverStats.scheduled || 0,
        paused: serverStats.paused || 0,
        archived: serverStats.archived || 0,
      };
    }
    return {
      total: totalResults || banners.length,
      active: banners.filter((b) => b.status === 'active').length,
      scheduled: banners.filter((b) => b.status === 'scheduled').length,
      paused: banners.filter((b) => b.status === 'paused').length,
      archived: banners.filter((b) => b.status === 'archived').length,
    };
  }, [serverStats, banners, totalResults]);

  const handleDelete = useCallback(
    async (id: string) => {
      if (!confirm('Delete this banner? This cannot be undone.')) return;
      try {
        await bannerService.deleteBanner(id, token);
        toast.success('Banner deleted');
        refresh();
      } catch (err: any) {
        toast.error(err.message || 'Failed to delete banner');
      }
    },
    [token, refresh]
  );

  const handleStatusChange = useCallback(
    async (id: string, status: string) => {
      try {
        await bannerService.updateBannerStatus(id, status, token);
        toast.success(`Banner ${status}`);
        refresh();
      } catch (err: any) {
        toast.error(err.message || 'Failed to update status');
      }
    },
    [token, refresh]
  );

  const handleClone = useCallback(
    async (id: string) => {
      try {
        await bannerService.cloneBanner(id, token);
        toast.success('Banner cloned');
        refresh();
      } catch (err: any) {
        toast.error(err.message || 'Failed to clone banner');
      }
    },
    [token, refresh]
  );

  const { table, setData } = useTanStackTable<BannerListItem>({
    tableData: banners,
    columnConfig: bannersListColumns,
    options: {
      initialState: {
        pagination: { pageIndex: 0, pageSize: pageSizeState },
      },
      enableColumnResizing: false,
      getRowId: row => row._id ?? row.slug ?? '',
      meta: {
        onDelete: handleDelete,
        onStatusChange: handleStatusChange,
        onClone: handleClone,
      },
    },
  });

  useEffect(() => {
    setData(banners);
  }, [banners, setData]);

  useEffect(() => {
    table.setPageSize(pageSizeState);
  }, [pageSizeState, table]);

  useEffect(() => { table.resetRowSelection(); }, [table, page, pageSizeState, searchQuery, statusFilter, placementFilter]);

  const selectedCount = table.getSelectedRowModel().rows.length;

  const handleBulkStatusChange = useCallback(
    async (status: string) => {
      const selectedIds = table
        .getSelectedRowModel()
        .rows.map((r) => r.original._id)
        .filter(Boolean);
      if (!selectedIds.length) return;
      try {
        await bannerService.bulkUpdateStatus(selectedIds, status, token);
        toast.success(`${selectedIds.length} banner(s) set to ${status}`);
        table.resetRowSelection();
        refresh();
      } catch (err: any) {
        toast.error(err.message || 'Bulk update failed');
      }
    },
    [table, token, refresh]
  );

  if (sessionStatus === 'loading') return <LoadingSkeleton />;
  if (sessionStatus !== 'authenticated') {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Text className="text-gray-500">Please sign in to view banners</Text>
      </div>
    );
  }

  return (
    <div className={cn('space-y-5', className)}>
      {/* POS-style hero band */}
      <BannerHero
        total={stats.total}
        active={stats.active}
        loading={isLoading}
        onRefresh={refresh}
      />

      <StatsHeader
        stats={stats}
        activeFilter={statusFilter}
        onFilterChange={handleStatusFilterChange}
      />

      {/* Toolbar */}
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[200px] max-w-md flex-1">
            <svg
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="search"
              aria-label="Search banners"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by title, subtitle or CTA…"
              className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-9 pr-4 text-sm text-gray-900 transition-all placeholder:text-gray-400 focus:border-[#b20202] focus:outline-none focus:ring-2 focus:ring-[#b20202]/20"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            )}
          </div>

          <select aria-label="Filter by storefront placement" value={placementFilter}
            onChange={event => { setPlacementFilter(event.currentTarget.value); setPage(1); }}
            className="h-10 min-w-40 rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
            <option value="">All placements</option>
            {BANNER_PLACEMENT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>

          <div className="flex flex-wrap items-center gap-3">
            <Text className="whitespace-nowrap text-sm text-gray-500">
              {totalResults.toLocaleString()} banner
              {totalResults !== 1 ? 's' : ''}
            </Text>
            <Button variant="outline" onClick={refresh} className="h-10">
              <PiArrowsClockwiseBold className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            <Link href={routes.eCommerce.createBanner}>
              <Button className="h-10 border-0 bg-[#b20202] text-white hover:bg-[#9f0101]">
                <PiPlusBold className="mr-2 h-4 w-4" />
                Add Banner
              </Button>
            </Link>
          </div>
        </div>
        {placementFilter && (
          <p className="mt-3 text-xs text-gray-600">Lower display order first. Priority breaks ties.</p>
        )}
      </div>

      {/* Bulk action bar */}
      {selectedCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-[#b20202]/20 bg-[#fef2f2] p-3"
        >
          <Text className="text-sm font-semibold text-[#b20202]">
            {selectedCount} selected
          </Text>
          <Button
            size="sm"
            onClick={() => handleBulkStatusChange('active')}
            className="border-0 bg-[#b20202] text-white hover:bg-[#9f0101]"
          >
            Activate
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleBulkStatusChange('paused')}
          >
            Pause
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleBulkStatusChange('archived')}
          >
            Archive
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => table.resetRowSelection()}
          >
            Clear
          </Button>
        </motion.div>
      )}

      {/* Data — desktop table / mobile cards */}
      {isLoading ? (
        <LoadingSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} />
      ) : banners.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-white py-16 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
            <PiPlusBold className="h-8 w-8 text-gray-400" />
          </div>
          <Text className="mb-2 text-lg font-semibold text-gray-900">
            No banners found
          </Text>
          <Text className="mb-6 text-gray-500">
            {searchQuery || statusFilter || placementFilter
              ? 'Try adjusting your search or filters'
              : 'Get started by creating your first banner'}
          </Text>
          {!searchQuery && !statusFilter && !placementFilter && (
            <Link href={routes.eCommerce.createBanner}>
              <Button className="border-0 bg-[#b20202] text-white hover:bg-[#9f0101]">
                <PiPlusBold className="mr-2 h-4 w-4" />
                Create Banner
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 bg-white md:block">
            <Table table={table} variants="modern" />
          </div>
          <BannerMobileCards
            banners={banners}
            onStatusChange={handleStatusChange}
            onClone={handleClone}
            onDelete={handleDelete}
          />
          <ServerPagination
            page={page}
            pageSize={pageSizeState}
            total={totalResults}
            onPageChange={setPage}
            onPageSizeChange={handlePageSizeChange}
          />
        </>
      )}
    </div>
  );
}
