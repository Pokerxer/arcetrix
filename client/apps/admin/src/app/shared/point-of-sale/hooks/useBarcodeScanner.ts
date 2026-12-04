import { useEffect, useRef, type RefObject } from 'react';

const SCANNER_MAX_CHAR_MS = 40;
const SCANNER_MIN_LENGTH = 3;
const SCANNER_IDLE_MS = 80;

type ScannerOptions = {
  enabled?: boolean;
  searchInput?: RefObject<HTMLInputElement | null>;
};

/** Capture keyboard-wedge scans while keeping the buffer across React rerenders. */
export function useBarcodeScanner(
  onScan: (barcode: string) => void,
  { enabled = true, searchInput }: ScannerOptions = {}
) {
  const latestScan = useRef(onScan);

  useEffect(() => {
    latestScan.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    let code = '';
    let lastCharacterTime = 0;
    let sequenceTarget: EventTarget | null = null;
    let idleTimer: ReturnType<typeof setTimeout>;

    function reset() {
      code = '';
      sequenceTarget = null;
      clearTimeout(idleTimer);
    }

    function flush() {
      const scannedCode = code.trim();
      reset();
      if (scannedCode.length >= SCANNER_MIN_LENGTH) {
        latestScan.current(scannedCode);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const inSearch = !!searchInput?.current && target === searchInput.current;
      const element = target instanceof Element ? target : null;
      if (
        event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
        element?.matches('textarea') ||
        (searchInput && !inSearch &&
          element?.closest('input, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"]'))
      ) {
        reset();
        return;
      }

      const now = Date.now();
      if (sequenceTarget !== target) reset();

      if (event.key === 'Enter') {
        if (code.trim().length >= SCANNER_MIN_LENGTH) {
          event.preventDefault();
          event.stopPropagation();
          flush();
        } else {
          reset();
        }
        return;
      }

      if (event.key === 'Shift') return;
      if (event.key.length !== 1 || event.repeat) {
        reset();
        return;
      }

      if (now - lastCharacterTime > SCANNER_MAX_CHAR_MS) reset();
      sequenceTarget = target;
      code += event.key;
      lastCharacterTime = now;

      clearTimeout(idleTimer);
      // In search, Enter confirms the code and ordinary typing stays a filter.
      // Outside search, scanners without an Enter suffix can finish on silence.
      idleTimer = setTimeout(inSearch ? reset : flush, SCANNER_IDLE_MS);
    }

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      reset();
    };
  }, [enabled, searchInput]);
}
