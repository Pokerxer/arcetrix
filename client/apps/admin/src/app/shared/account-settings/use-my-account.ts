'use client';
// app/shared/account-settings/use-my-account.ts — load the signed-in user's
// account once per session token, with retry and in-place replacement after a save.
import { useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { fetchMyAccount, type MyAccount } from './account-api';

export const ACCOUNT_UPDATED_EVENT = 'arcetrix:account-updated';

/** Lets the avatar menu pick up a new name/photo without a fresh sign-in. */
export function announceAccountUpdate(account: MyAccount) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(ACCOUNT_UPDATED_EVENT, {
      detail: {
        displayName: account.displayName,
        avatarUrl: account.avatarUrl,
      },
    })
  );
}

export interface MyAccountState {
  token: string;
  account: MyAccount | null;
  loading: boolean;
  error: string;
  reload: () => void;
  replace: (account: MyAccount) => void;
}

export function useMyAccount(): MyAccountState {
  const { data: session, status } = useSession();
  const token =
    status === 'authenticated'
      ? ((session?.user as { token?: string } | undefined)?.token ?? '')
      : '';
  const [account, setAccount] = useState<MyAccount | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (status === 'loading') return;
    if (!token) {
      setLoading(false);
      setError('Your session has expired. Please sign in again.');
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchMyAccount(token, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setAccount(next);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Your account could not be loaded.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, status, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const replace = useCallback((next: MyAccount) => {
    setAccount(next);
    announceAccountUpdate(next);
  }, []);

  return { token, account, loading, error, reload, replace };
}
