"use client";

import { useEffect } from "react";

// The parse-time guard script itself is rendered by the server root layout
// (src/app/layout.tsx <head>) from extensionNoiseGuardScript.ts — a raw
// <script> emitted by a SERVER component executes during HTML parsing, while a
// script rendered by a client component is never executed on the client and
// makes React log "Encountered a script tag while rendering React component"
// on hydration. This client component therefore renders nothing; it exists for
// defense-in-depth after hydration, when Next's dev overlay has re-wrapped
// console.error on top of the guard's early patch: re-apply the filter for any
// extension noise that fires post-hydration. The window listeners are already
// in place (the inline script ran first during HTML parsing), so only the
// console.error stream needs the re-wrap.
export default function ExtensionNoiseGuard() {
  useEffect(() => {
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      const text = args
        .map((a) => (a instanceof Error ? a.stack ?? a.message : String(a)))
        .join(" ");
      if (text && /MetaMask|metamask|inpage\.js|contentscript\.js/i.test(text)) {
        return;
      }
      originalError.apply(console, args);
    };
    return () => {
      console.error = originalError;
    };
  }, []);

  return null;
}
