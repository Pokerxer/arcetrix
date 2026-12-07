---
name: warehouse-detail-search-pagination
description: Warehouse detail page (/warehouses/[id]) multi-term search chips, status filter dropdown and client-side pagination (50/page default)
type: project
---

# Warehouse detail — search, filters, pagination (2026-12-07, UNCOMMITTED)

Page: `/warehouses/[id]` → `client/apps/admin/src/app/shared/warehouses/warehouse-detail/`.

## Behaviour
- **Multi-product search.** Type a name, press **Enter** → it becomes a chip and the
  box clears for the next product. A line shows when it matches **ANY** chip (or the
  text still being typed, debounced 250 ms). Within one term every word must appear
  in name/SKU/size (`jack 75` finds "Jack Daniel's … 75cl").
  Backspace in an empty box removes the last chip; Esc clears the draft; pasting a
  multi-line list (or typing `a, b, c` + Enter) adds one chip per item. Max 30 chips.
- **Status filter dropdown:** All / In stock / Low / Out / Low or out / Below reorder
  point. `low_out` is still toggled by the Low / Out stats card.
- **Pagination:** client-side, **50 per page default**, options 25/50/100/200.
  Search, filter, sort or page-size changes reset to page 1; an out-of-range page is
  clamped. Totals bar + exports still cover ALL filtered lines; the table footer
  now reads "This page · N lines" and sums only the visible page.
- **URL:** `?q=a&q=b` (repeated), `f=`, `page=` (omitted on 1), `per=` (omitted at 50).
  Typed-but-uncommitted text is NOT in the URL.

## Files
- `stock-filters.ts` — pure logic (terms, status match, paginate, pageWindow) +
  `stock-filters.test.ts` (11 tests).
- `stock-toolbar.tsx` — chip input + status select (rewritten).
- `stock-pager.tsx` — new pager.
- `index.tsx` — state/URL wiring; `export-helpers.ts` context note names the filter.

## Why client-side
`GET /api/warehouses/:id/stock` returns every line in one response (WH-001 = 1,361
lines), so filtering/paging never re-fetches. If a warehouse grows past a few
thousand lines, move paging server-side.

## Gotcha
The toolbar's debounce fires `onLiveQueryChange('')` on mount; `setLiveQuery` ignores
unchanged values via a ref, otherwise a shared `?page=3` link resets to page 1.

## Verified
Browser (local admin :3001, live data, read-only): two chips → 20 of 1,361 lines,
URL `?q=jack&q=hennessy`; 50 cards/page, 28 pages; page 2 = 51–100; Out of stock →
123 lines; `?view=table&page=3&per=100` reload → 201–300, 100 rows, footer 5,929 vs
totals 42,030. Vitest warehouse-detail 30/30; tsc no errors in warehouse-detail.
