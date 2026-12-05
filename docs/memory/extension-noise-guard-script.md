# Extension noise guard — parse-time script placement

`ExtensionNoiseGuard` (client, `src/components/Layout/ExtensionNoiseGuard.tsx`)
renders nothing. The actual guard is a raw inline `<script>` rendered by the
SERVER root layout (`src/app/layout.tsx`, `<head>`) from the plain module
`src/components/Layout/extensionNoiseGuardScript.ts`.

Why: a `<script>` rendered by a client component is never executed on the
client and makes React log "Encountered a script tag while rendering React
component" on hydration (seen in dev, Next 16.4.5). The obvious alternatives
were checked and rejected:

- `next/script` with `strategy="beforeInteractive"` + inline content: in dev
  Next emits the inline body as a `self.__next_s.push(...)` flight payload, so
  it would still client-render during hydration — not a guaranteed parse-time
  execution path.
- Raw script inside the client component: worked when SSR'd, but triggers the
  React hydration error above.

The server-component `<head>` raw script is the deterministic parse-time path
(the JSON-LD blocks in the same head render as plain executing scripts) and
executes before the Next bundle registers dev-overlay `error` /
`unhandledrejection` listeners, which is the whole point of the guard: wallet
extensions (MetaMask etc.) inject `inpage.js` at `document_start` and their
noise is swallowed at the window before the overlay can capture it.

`ExtensionNoiseGuard` itself keeps only the post-hydration
`console.error` re-wrap (the dev overlay re-wraps it on top of the guard's
early patch). Scoping stays strict: extension URL schemes + wallet script
names only — real app errors never match, nothing legitimate is swallowed.
