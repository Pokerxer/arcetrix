'use client';

import { useCallback, useEffect, useState } from 'react';
import { businessFetch, errorMessage } from './business-api';

export function useBusinessData<T>(path: string | null, fetcher: (path: string, options?: RequestInit) => Promise<T> = businessFetch) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => {
    setResult(undefined);
    setVersion(current => current + 1);
  }, []);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    fetcher(path, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ path, data }); },
      error => { if (!controller.signal.aborted) setResult({ path, error: errorMessage(error) }); },
    );
    return () => controller.abort();
  }, [fetcher, path, version]);

  return {
    data: result?.path === path ? result.data : undefined,
    error: result?.path === path ? result.error : undefined,
    loading: Boolean(path && result?.path !== path),
    reload,
  };
}
