/**
 * A signal that aborts when `signal` aborts or after `ms`, whichever comes
 * first — the portable form of
 * `AbortSignal.any([signal, AbortSignal.timeout(ms)])`.
 *
 * `AbortSignal.any` only exists from Safari 17.4 / Chrome 116, so on older
 * browsers calling it throws a TypeError before the fetch is even sent
 * ("undefined is not a function (near '...AbortSignal.any...')"). Never call
 * it directly in client code; use this helper.
 *
 * The timeout must be locally observable (`didTimeOut()`): Safari's fetch
 * rejects with its own generic `AbortError: Fetch is aborted` instead of the
 * `TimeoutError` reason passed to `abort()`, so the rejection alone cannot
 * tell "our timer fired" from "the parent unmounted" — callers that log
 * failures need the difference.
 */
export function timedSignal(signal: AbortSignal, ms: number): { signal: AbortSignal; didTimeOut: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;
  if (signal.aborted) {
    controller.abort(signal.reason);
    return { signal: controller.signal, didTimeOut: () => false };
  }
  const onAbort = () => {
    clearTimeout(timer);
    controller.abort(signal.reason);
  };
  const timer = setTimeout(() => {
    signal.removeEventListener('abort', onAbort);
    timedOut = true;
    controller.abort(typeof DOMException === 'function'
      ? new DOMException('The operation timed out.', 'TimeoutError')
      : new Error('The operation timed out.'));
  }, ms);
  signal.addEventListener('abort', onAbort, { once: true });
  return { signal: controller.signal, didTimeOut: () => timedOut };
}

export function signalWithTimeout(signal: AbortSignal, ms: number): AbortSignal {
  return timedSignal(signal, ms).signal;
}
