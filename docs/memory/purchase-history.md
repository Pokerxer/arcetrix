---
name: Purchase order history
description: The admin purchase list loads all tenant-scoped API pages before applying search, filters and display pagination.
type: project
---

The admin /purchases list uses `purchaseOrderService.getAllPurchaseOrders` with its full-history option. The optional vendor URL filter is sent on every request. The API keeps its default limit of ten for ordinary callers and sorts ties on creation time by ID. Each load walks the batch count from its first response, accounting for any subsequent reduction in page count. Refresh, navigation and session changes cancel obsolete loads.

Search, sorting, tab counts and graphs use the loaded history. List and grid show 25 filtered orders per page and return to the first page when filters or sorting change.

Run `npm test -- src/app/shared/purchases/purchases-orders.test.tsx src/services/purchaseOrder.service.test.ts` from `client/apps/admin` to exercise an older order reached through paging and search.
