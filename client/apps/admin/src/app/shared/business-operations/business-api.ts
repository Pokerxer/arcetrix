'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { PLATFORM_ROLES } from '@/types/authorization';

const origin = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export type Pagination = { page: number; limit: number; total: number };
type Envelope<T> = { success: boolean; message?: string; data: T; pagination?: Pagination };

export function useBusinessApi() {
  const { data: session, status } = useSession();
  const token = session?.user?.token;
  const role = session?.user?.role;
  const allowed = !!token && PLATFORM_ROLES.some(platformRole => platformRole === role);

  const call = useCallback(async <T,>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal) => {
    if (!allowed) throw new Error('Platform administrator access is required.');

    const response = await fetch(`${origin}/api/business${path}`, {
      method,
      signal,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null) as Envelope<T> | null;
    if (!response.ok || !payload?.success) {
      const fields = (payload as { fields?: string[] } | null)?.fields ?? [];
      throw new Error([payload?.message, fields.length && `Check: ${fields.join(', ')}`]
        .filter(Boolean).join(' ') || 'The request could not be completed.');
    }
    return payload;
  }, [allowed, token]);

  const download = useCallback(async (path: string, filename: string) => {
    if (!allowed) throw new Error('Platform administrator access is required.');
    const response = await fetch(`${origin}/api/business${path}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('The attachment could not be downloaded.');
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [allowed, token]);

  return { call, download, allowed, pending: status === 'loading' };
}

export function useBusinessResource<T>(path: string, { retainOnError = false } = {}) {
  const { allowed, pending, call } = useBusinessApi();
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ path: string; sessionCall: typeof call; version: number; data?: Envelope<T>; error?: string }>();
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    if (!allowed) return;
    const abort = new AbortController();
    call<T>(path, 'GET', undefined, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setResult({ path, sessionCall: call, version, data });
      })
      .catch((error: Error) => {
        if (!abort.signal.aborted) setResult(previous => ({
          path, sessionCall: call, version, error: error.message,
          data: retainOnError && previous?.path === path && previous.sessionCall === call ? previous.data : undefined,
        }));
      });
    return () => abort.abort();
  }, [allowed, call, path, version, retainOnError]);

  const current = result?.path === path && result.sessionCall === call ? result : undefined;
  return {
    data: allowed ? current?.data : undefined,
    error: pending ? undefined : allowed ? current?.error : 'Platform administrator access is required.',
    busy: pending || (allowed && !current),
    refreshing: allowed && !!current && current.version !== version,
    reload,
    call,
  };
}

export function useBusinessAction() {
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const perform = async (action: () => Promise<void>, success: string) => {
    if (lock.current) return;
    lock.current = true;
    setWorking(true);
    setFailure('');
    setNotice('');
    try {
      await action();
      setNotice(success);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'The action could not be completed.');
    } finally {
      lock.current = false;
      setWorking(false);
    }
  };
  return { working, failure, notice, perform };
}
