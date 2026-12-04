---
name: POS thermal receipt paper placement
description: Printed POS slips must drop on-screen card spacing and stay 80mm wide, centred on wider paper.
type: project
---

2026-11-24: `/pos/sell` receipt printing went through `printReceiptElement`,
which serializes the on-screen `paperRef` div into a hidden print iframe. Two
placement defects: the div's inline `padding: 24px 20px 20px` (modal preview
styling) beat the print `*` reset and put the first line 26px in / 28px down on
an 80mm roll; and `body{max-width:100%}` in print let the slip stretch to full
A4 width. Measured in headless Chromium, not inferred.

Fix lives in `pos-receipt-print.ts`: `preparePrintElement` clones the node and
strips on-screen spacing (never mutating the live receipt), `buildPrintDocument`
owns the print HTML, and the stylesheet keeps the slip at `width:80mm` with
`max-width:100%` and `margin:0 auto`. `@page{margin:0}` still applies. The
`/pos/sell/orders` reprint shares this path and is fixed too. Colour,
typography, copy count and page-break behaviour are unchanged. Physical printer
verification (feed/tear offset) is still outstanding; ESC/POS remains deferred.
See `docs/superpowers/specs/RESUME-pos-receipt-paper-placement.md`.
