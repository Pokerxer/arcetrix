import { routes } from '@/config/routes';
import { isProductItem, requestStatuses, type ProcurementRequest } from './records';

export const requestsPath = `${routes.businessOperations}/requests`;
export const requestPageSize = 25;

/** Stage tabs mirror `adminRequestStages` in server/routes/businessRequest.routes.js:
 *  every non-draft status belongs to exactly one tab. */
export const requestStageTabs = [
  ['', 'All requests'],
  ['review', 'To review'],
  ['sourcing', 'Sourcing'],
  ['quotations', 'Quotations'],
  ['payments', 'Payment due'],
  ['procurement', 'Procurement'],
  ['deliveries', 'Delivery'],
  ['closed', 'Closed'],
] as const;

export type StageCounts = Partial<
  Record<'all' | (typeof requestStageTabs)[number][0], number>
>;

export const stageCount = (counts: StageCounts | undefined, stage: string) =>
  counts?.[(stage || 'all') as keyof StageCounts];

export type RequestQueueFilter = {
  q: string;
  status: string;
  stage: string;
  recurring: boolean;
  page: number;
};

export type RequestQueueParams = Partial<Record<keyof RequestQueueFilter, string | string[]>>;

export function readRequestQueueFilter({ q, status, stage, recurring, page }: RequestQueueParams = {}): RequestQueueFilter {
  const exactStatus = typeof status === 'string' && requestStatuses.includes(status) ? status : '';
  const pageNumber = typeof page === 'string' && /^\d+$/.test(page) ? Number(page) : 1;
  return {
    q: typeof q === 'string' ? q.trim().slice(0, 80) : '',
    status: exactStatus,
    stage: exactStatus ? '' : requestStageTabs.find(([value]) => value === stage)?.[0] ?? '',
    recurring: recurring === 'true',
    page: Math.min(1000, Math.max(1, pageNumber)),
  };
}

export function requestQueueQuery(filter: RequestQueueFilter) {
  const query = new URLSearchParams();
  if (filter.q) query.set('q', filter.q);
  if (filter.status) query.set('status', filter.status);
  if (filter.stage) query.set('stage', filter.stage);
  if (filter.recurring) query.set('recurring', 'true');
  if (filter.page > 1) query.set('page', String(filter.page));
  return query;
}

export function requestQueueHref(filter: RequestQueueFilter, requestId?: string) {
  const path = requestId ? `${requestsPath}/${encodeURIComponent(requestId)}` : requestsPath;
  const query = requestQueueQuery(filter);
  return query.size ? `${path}?${query}` : path;
}

/** Sections and notes are presentation rows; only product lines are sourced. */
export const productLineCount = (row: Pick<ProcurementRequest, 'items'>) =>
  (row.items ?? []).filter(isProductItem).length;

const settled = new Set(['delivered', 'completed', 'cancelled', 'expired']);

/** Today's calendar date in Lagos, as YYYY-MM-DD. */
export function lagosToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** A request is overdue once its requested delivery day has passed in Lagos
 *  and it has not been delivered, completed, cancelled or expired. */
export function isDeliveryOverdue(
  row: Pick<ProcurementRequest, 'deliveryDate' | 'status'>,
  now = new Date()
) {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(row.deliveryDate ?? '')?.[0];
  return !!day && !settled.has(row.status) && day < lagosToday(now);
}

export type WalkinLine = {
  name: string;
  quantity: string;
  unit: string;
  size: string;
  packaging: string;
};

/** Blank rows are ignored; a partly filled row must have a name and a whole
 *  quantity between 1 and 100,000. Returns the cleaned lines or an error. */
export function walkinLines(rows: WalkinLine[]): {
  lines: Array<Record<string, string | number>>;
  error?: string;
} {
  const lines: Array<Record<string, string | number>> = [];
  for (const [index, row] of rows.entries()) {
    const name = row.name.trim();
    const filled = [
      row.name,
      row.quantity,
      row.unit,
      row.size,
      row.packaging,
    ].some((value) => value.trim());
    if (!filled) continue;
    const quantity = Number(row.quantity);
    if (!name)
      return {
        lines: [],
        error: `Enter a product name for line ${index + 1}.`,
      };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) {
      return {
        lines: [],
        error: `Enter a whole quantity from 1 to 100,000 for ${name}.`,
      };
    }
    lines.push({
      name,
      quantity,
      unit: row.unit.trim() || 'unit',
      ...(row.size.trim() && { size: row.size.trim() }),
      ...(row.packaging.trim() && { packaging: row.packaging.trim() }),
    });
  }
  return { lines };
}
