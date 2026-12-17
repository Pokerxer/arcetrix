// What the dashboard does when the API says an access token was revoked.
//
// The server answers `401 { code: 'TOKEN_REVOKED' }` once User.tokenVersion
// has moved on (a sign-out on another device, a password or two-factor
// change, "Sign out other sessions"). Policy, in order:
//   1. Ask NextAuth for ONE forced refresh (`update({ forceRefresh: true })`).
//      A session whose refresh token is still valid carries on with a new
//      access token; the request that hit the 401 is not replayed.
//   2. If that refresh does not produce a new access token, sign out.
//   3. Loop guard: a second TOKEN_REVOKED within LOOP_WINDOW_MS of a refresh
//      that "worked" means the new token is refused too, so sign out instead
//      of refreshing forever. Concurrent 401s share one refresh.

export const TOKEN_REVOKED = 'TOKEN_REVOKED';
export const LOOP_WINDOW_MS = 30_000;

export interface RevocationDeps {
  /** Force a refresh; resolve to the new access token, or null if none. */
  refresh: () => Promise<string | null>;
  signOut: () => void | Promise<void>;
  /** Access token in use right now (to tell whether the refresh changed it). */
  currentToken: () => string | null | undefined;
  now?: () => number;
}

export function createRevocationHandler(deps: RevocationDeps) {
  const now = deps.now || (() => Date.now());
  let inFlight: Promise<void> | null = null;
  let lastRefreshAt = 0;
  let signingOut = false;

  const signOutOnce = async () => {
    if (signingOut) return;
    signingOut = true;
    await deps.signOut();
  };

  return {
    get signingOut() {
      return signingOut;
    },
    onRevoked(): Promise<void> {
      if (signingOut) return Promise.resolve();
      if (inFlight) return inFlight;
      if (lastRefreshAt && now() - lastRefreshAt < LOOP_WINDOW_MS) {
        return signOutOnce();
      }
      const before = deps.currentToken() || null;
      inFlight = (async () => {
        let next: string | null = null;
        try {
          next = await deps.refresh();
        } catch {
          next = null;
        }
        if (next && next !== before) lastRefreshAt = now();
        else await signOutOnce();
      })().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
  };
}

/** Pull the request URL out of fetch's first argument. */
function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return (input as Request).url || '';
}

/**
 * Wrap `fetch` so 401 TOKEN_REVOKED answers from the API reach `onRevoked`.
 * The response is returned untouched (the body is read from a clone).
 * Returns a function that restores the original fetch.
 */
export function watchForRevokedTokens(
  target: { fetch: typeof fetch },
  apiUrl: string,
  onRevoked: () => unknown
): () => void {
  const original = target.fetch;
  // Browsers throw "Illegal invocation" when window.fetch is called unbound.
  const call = original.bind(target);
  const base = apiUrl.replace(/\/+$/, '');
  const wrapped: typeof fetch = async (input, init) => {
    const response = await call(input, init);
    if (response.status === 401 && requestUrl(input).startsWith(base)) {
      response
        .clone()
        .json()
        .then((body: unknown) => {
          if (
            body &&
            typeof body === 'object' &&
            (body as { code?: unknown }).code === TOKEN_REVOKED
          ) {
            void onRevoked();
          }
        })
        .catch(() => {});
    }
    return response;
  };
  target.fetch = wrapped;
  return () => {
    if (target.fetch === wrapped) target.fetch = original;
  };
}
