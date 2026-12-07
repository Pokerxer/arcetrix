'use client';

import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react';
import { useCallback, useEffect, useId, useState } from 'react';
import { PiChartBarBold, PiTrendUpBold } from 'react-icons/pi';
import WarehouseAnalysis from '../warehouse-analysis';
import ProfitAnalysis from './profit-analysis';

const reports = [
  {
    hash: '#profit-analysis',
    label: 'Profit & tax',
    description: 'Sales, transfers, and net tax by date.',
    Icon: PiTrendUpBold,
  },
  {
    hash: '#stock-analysis',
    label: 'Current stock',
    description: 'On-hand, reserved, and available stock.',
    Icon: PiChartBarBold,
  },
] as const;

type ReportHash = (typeof reports)[number]['hash'];
const defaultReport = reports[0].hash;

export default function StockProfitWorkspace({
  warehouseId,
  warehouseName,
  token,
  active = true,
}: {
  warehouseId: string;
  warehouseName: string;
  token: string;
  active?: boolean;
}) {
  const descriptionId = useId();
  const [view, setView] = useState<{
    selected: ReportHash;
    visited: readonly ReportHash[];
  }>({ selected: defaultReport, visited: [] });

  const select = useCallback((hash: ReportHash) => {
    setView((current) => {
      const visited = current.visited.includes(hash);
      if (current.selected === hash && visited) return current;
      return {
        selected: hash,
        visited: visited ? current.visited : [...current.visited, hash],
      };
    });
  }, []);

  useEffect(() => {
    function sync() {
      const report = reports.find(({ hash }) => hash === window.location.hash);
      select(report?.hash ?? defaultReport);
    }
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [select]);

  function changeReport(index: number) {
    const { hash } = reports[index];
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    select(hash);
  }

  return (
    <TabGroup
      manual
      selectedIndex={reports.findIndex(({ hash }) => hash === view.selected)}
      onChange={changeReport}
      className="space-y-5"
    >
      <TabList
        aria-label="Warehouse reports"
        className="grid auto-rows-fr gap-2 rounded-2xl border border-[#ece4d6] bg-[#f8f5f0] p-2 sm:grid-cols-2"
      >
        {reports.map(({ hash, label, description, Icon }, index) => (
          <Tab
            key={hash}
            aria-label={label}
            aria-describedby={`${descriptionId}-${index}`}
            className="group flex min-h-16 min-w-0 items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:bg-white/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b20202] data-[selected]:border-[#b20202]/20 data-[selected]:bg-white data-[selected]:shadow-sm sm:px-4"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eee7dd] text-[#65594e] group-data-[selected]:bg-[#b20202]/10 group-data-[selected]:text-[#b20202]">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[#2a2420] group-data-[selected]:text-[#b20202]">
                {label}
              </span>
              <span id={`${descriptionId}-${index}`} className="block text-xs leading-5 text-gray-600">
                {description}
              </span>
            </span>
          </Tab>
        ))}
      </TabList>
      <TabPanels className="min-w-0">
        <TabPanel unmount={false}>
          {view.visited.includes('#profit-analysis') && (
            <ProfitAnalysis
              warehouseId={warehouseId}
              warehouseName={warehouseName}
              token={token}
              active={active && view.selected === '#profit-analysis'}
            />
          )}
        </TabPanel>
        <TabPanel unmount={false}>
          {view.visited.includes('#stock-analysis') && (
            <WarehouseAnalysis warehouseId={warehouseId} />
          )}
        </TabPanel>
      </TabPanels>
    </TabGroup>
  );
}
