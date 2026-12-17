// @ts-nocheck
'use client';

import { SessionProvider, useSession, signOut } from 'next-auth/react';
import { useEffect, useRef } from 'react';
import {
  createRevocationHandler,
  watchForRevokedTokens,
} from './token-revocation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

function SessionHandler({ children }: { children: React.ReactNode }) {
  const { data: session, update } = useSession();
  const tokenRef = useRef<string | undefined>(undefined);
  tokenRef.current = session?.user?.token;
  const updateRef = useRef(update);
  updateRef.current = update;

  useEffect(() => {
    if (session?.error === 'RefreshAccessTokenError') {
      signOut({ callbackUrl: '/signin' });
    }
  }, [session]);

  // 401 TOKEN_REVOKED from the API: refresh once, else sign out (no loops).
  // See token-revocation.ts for the policy.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = createRevocationHandler({
      currentToken: () => tokenRef.current,
      refresh: async () => {
        const next = await updateRef.current({ forceRefresh: true });
        if (!next || next.error) return null;
        return next.user?.token || null;
      },
      signOut: () => signOut({ callbackUrl: '/signin' }),
    });
    return watchForRevokedTokens(window, API_URL, () => handler.onRevoked());
  }, []);

  return <>{children}</>;
}

export default function AuthProvider({
  children,
  session,
}: {
  children: React.ReactNode;
  session: any;
}): React.ReactNode {
  return (
    <SessionProvider session={session}>
      <SessionHandler>{children}</SessionHandler>
    </SessionProvider>
  );
}
