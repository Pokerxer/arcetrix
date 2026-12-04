'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { API_URL } from '@/lib/api';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { signalWithTimeout } from '@/lib/abortSignal';
import { readDeviceShopInterests, scoreShopInterests, setShopInterestAccountSink, type InterestEvent } from '@/lib/shop-interests';

type Profile = { accountId: string; generation: string | null; consentedAt?: number; consentNoticeVersion?: number; events: InterestEvent[] };
type Settings = { account: boolean; snapshot: string; enabled: boolean; loading: boolean; error: boolean; toggle: (enable: boolean) => void; download: () => void };
const Context = createContext<Settings | null>(null);
export const useAccountShopInterests = () => useContext(Context);

function downloadInterests(profile: Profile) {
  const data = {
    syncEnabled: Boolean(profile.generation), consentedAt: profile.consentedAt ?? null,
    consentNoticeVersion: profile.consentNoticeVersion ?? null, events: profile.events,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'drinksharbour-shop-interests.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function AccountShopInterestProvider({ children, marketplace }: { children: ReactNode; marketplace: boolean }) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const accountId = marketplace && isAuthenticated && user?.role === 'customer' ? user._id : null;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const changeSettings = useRef<(enable: boolean) => void>(() => {});
  const download = useRef<() => void>(() => {});
  const current = profile?.accountId === accountId ? profile : null;

  useEffect(() => {
    if (!accountId) { setProfile(null); return; }
    const abort = new AbortController();
    let generation: string | null = null;
    let queue: Promise<void> = Promise.resolve();
    let changingSettings = false;

    function request(change?: object, settings = false, exportProfile = false) {
      queue = queue.then(async () => {
        if (abort.signal.aborted) return;
        try {
          const response = await fetchWithAuth(`${API_URL}/api/users/me/shop-interests`, {
            cache: 'no-store', signal: signalWithTimeout(abort.signal, 10000), skipAuthRefresh: true,
            ...(change && { method: 'PATCH', body: JSON.stringify({ ...change, accountId }) }),
          });
          if (!response.ok) throw new Error('Unable to sync Shop interests');
          const { data } = await response.json() as { data: Profile };
          if (data.accountId !== accountId) throw new Error('Account changed');
          if (abort.signal.aborted) return;
          generation = data.generation;
          setProfile(data);
          setFailure(null);
          if (exportProfile) downloadInterests(data);
        } catch {
          if (!abort.signal.aborted && (!change || settings)) setFailure(accountId);
        } finally {
          if (settings && !abort.signal.aborted) { changingSettings = false; setBusy(null); }
        }
      });
    }

    request();
    const releaseSink = setShopInterestAccountSink(change => {
      if (generation && !changingSettings) request({ ...change, generation });
    });
    changeSettings.current = enable => {
      if (changingSettings) return;
      changingSettings = true;
      setBusy(accountId);
      request(enable ? { action: 'enable', events: readDeviceShopInterests() } : { action: 'disable' }, true);
    };
    download.current = () => {
      if (changingSettings) return;
      changingSettings = true;
      setBusy(accountId);
      request(undefined, true, true);
    };
    const refresh = () => request();
    window.addEventListener('focus', refresh);
    return () => {
      abort.abort();
      releaseSink();
      changeSettings.current = () => {};
      download.current = () => {};
      window.removeEventListener('focus', refresh);
    };
  }, [accountId]);

  return <Context.Provider value={{
    account: Boolean(accountId), enabled: Boolean(current?.generation),
    snapshot: scoreShopInterests(current?.events ?? []),
    loading: Boolean(isLoading || (accountId && ((!current && failure !== accountId) || busy === accountId))),
    error: Boolean(accountId && failure === accountId), toggle: enable => changeSettings.current(enable),
    download: () => download.current(),
  }}>{children}</Context.Provider>;
}
