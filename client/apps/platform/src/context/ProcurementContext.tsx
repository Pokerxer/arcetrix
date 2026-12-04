'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { businessFetch, createHref } from '@/app/business/_components/business-api';
import { writeRequests, type Organization, type RequestItem } from '@/app/business/_components/business-types';

export type ProcurementLine = RequestItem & { image?: string };
export type StagedProcurementLine = ProcurementLine & { stagingId: string };

interface ProcurementContextValue {
  organization?: Organization;
  organizations: Organization[];
  selectOrganization: (id: string) => void;
  items: StagedProcurementLine[];
  addItems: (lines: ProcurementLine[], mode?: 'add' | 'copy') => boolean;
  clearItems: (ids: string[]) => void;
  listHref: string;
}

const empty: ProcurementContextValue = {
  organizations: [], items: [], listHref: '/business/requests',
  selectOrganization: () => {}, addItems: () => false, clearItems: () => {},
};
const ProcurementContext = createContext(empty);
export const useProcurement = () => useContext(ProcurementContext);
export const procurementLineKey = ({ product, size, packaging, unit }: ProcurementLine) => JSON.stringify([product, size ?? '', packaging ?? '', unit]);
const storageEvent = 'dh-procurement-changed';
function readItems(key: string): StagedProcurementLine[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(rows) ? rows.filter(row => row && typeof row.stagingId === 'string' &&
      typeof row.name === 'string' && typeof row.unit === 'string' && Number.isInteger(row.quantity) && row.quantity > 0).slice(0, 200) : [];
  } catch { return []; }
}

export function ProcurementProvider({ children, marketplace }: { children: ReactNode; marketplace: boolean }) {
  const { isAuthenticated, user } = useAuth();
  const userId = marketplace && isAuthenticated ? (user?._id || user?.id) : undefined;
  const pathname = usePathname();
  const inBusiness = pathname?.startsWith('/business') === true;
  const [access, setAccess] = useState<{ userId: string; organizations: Organization[] }>();
  const [selection, setSelection] = useState<{ userId: string; id: string }>();
  const [saved, setSaved] = useState<{ key: string; items: StagedProcurementLine[] }>();

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    businessFetch<Organization[]>('/organizations', { signal: controller.signal, skipAuthRefresh: true } as RequestInit)
      .then(rows => {
        if (!controller.signal.aborted) setAccess({ userId, organizations: rows.filter(writeRequests) });
      }).catch(() => {
        if (!controller.signal.aborted) setAccess({ userId, organizations: [] });
      });
    return () => controller.abort();
  }, [userId, inBusiness]);

  const organizations = access?.userId === userId ? access?.organizations ?? empty.organizations : empty.organizations;
  const preference = selection?.userId === userId ? selection?.id : undefined;
  const organization = organizations.find(row => row._id === preference) ?? organizations[0];
  const key = userId && organization && `dh-procurement:${userId}:${organization._id}`;
  const items = key && saved?.key === key ? saved.items : empty.items;
  const selectOrganization = useCallback((id: string) => {
    if (!userId || !organizations.some(row => row._id === id)) return;
    setSelection({ userId, id });
    try { localStorage.setItem(`dh-procurement-org:${userId}`, id); } catch { /* Memory selection remains available. */ }
  }, [userId, organizations]);
  useEffect(() => {
    const candidate = inBusiness ? new URLSearchParams(window.location.search).get('organization') : null;
    if (!userId) return;
    if (candidate && organizations.some(row => row._id === candidate)) return selectOrganization(candidate);
    try {
      const remembered = localStorage.getItem(`dh-procurement-org:${userId}`);
      if (remembered && organizations.some(row => row._id === remembered)) setSelection({ userId, id: remembered });
    } catch { /* The first eligible organisation remains available. */ }
  }, [pathname, inBusiness, userId, organizations, selectOrganization]);

  useEffect(() => {
    if (!key) return;
    const update = () => setSaved({ key, items: readItems(key) });
    update();
    window.addEventListener('storage', update);
    window.addEventListener(storageEvent, update);
    return () => {
      window.removeEventListener('storage', update);
      window.removeEventListener(storageEvent, update);
    };
  }, [key]);

  function store(rows: StagedProcurementLine[]) {
    if (!key) return false;
    try { localStorage.setItem(key, JSON.stringify(rows)); }
    catch { return false; }
    setSaved({ key, items: rows });
    window.dispatchEvent(new Event(storageEvent));
    return true;
  }

  function addItems(lines: ProcurementLine[], mode: 'add' | 'copy' = 'add') {
    if (!key) return false;
    const rows = readItems(key);
    const batch = new Map<string, ProcurementLine>();
    for (const line of lines) {
      if (!line.product || !/^[a-f0-9]{24}$/i.test(line.product) || !line.name.trim() || !Number.isInteger(line.quantity) || line.quantity < 1) continue;
      const id = procurementLineKey(line);
      batch.set(id, { ...line, quantity: Math.min(100000, line.quantity + (batch.get(id)?.quantity ?? 0)) });
    }
    for (const [id, line] of batch) {
      const index = rows.findIndex(row => procurementLineKey(row) === id);
      if (index >= 0) {
        const previous = rows[index];
        const quantity = mode === 'copy' ? Math.max(previous.quantity, line.quantity) : previous.quantity + line.quantity;
        if (quantity !== previous.quantity) rows[index] = { ...previous, quantity: Math.min(100000, quantity), stagingId: crypto.randomUUID() };
      } else {
        if (rows.length >= 200) return false;
        rows.push({ ...line, quantity: Math.min(100000, line.quantity), stagingId: crypto.randomUUID() });
      }
    }
    return batch.size > 0 && store(rows);
  }

  return <ProcurementContext.Provider value={{
    organization, organizations, selectOrganization, items, addItems,
    clearItems: ids => { if (key) store(readItems(key).filter(row => !ids.includes(row.stagingId))); },
    listHref: organization ? `${createHref(organization._id)}&import=procurement` : empty.listHref,
  }}>{children}</ProcurementContext.Provider>;
}
