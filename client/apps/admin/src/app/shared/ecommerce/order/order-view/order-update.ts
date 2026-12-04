import type { Order } from '@/services/order.service';

const referenceId = (value: { _id: string } | string | null | undefined) =>
  typeof value === 'string' ? value : value?._id;

function keepDetails<T extends { _id: string }>(next: T | string | null | undefined, previous?: T | null) {
  if (typeof next === 'string' && next === referenceId(previous)) return previous;
  return typeof next === 'string' ? undefined : next;
}

/** Mutation responses can carry raw ObjectIds instead of populated item refs. */
export function mergeOrderUpdate(previous: Order | null, next: Order): Order {
  if (!previous || previous._id !== next._id) return next;
  const lines = new Map(previous.items.filter(line => line._id).map(line => [line._id, line]));
  return {
    ...previous, ...next,
    items: next.items.map((line, index) => {
      const before = line._id ? lines.get(line._id) : previous.items[index];
      return {
        ...line,
        product: keepDetails(line.product, before?.product) ?? null,
        subproduct: keepDetails(line.subproduct, before?.subproduct),
        size: keepDetails(line.size, before?.size),
        tenant: keepDetails(line.tenant, before?.tenant),
        platformWholesaleUnitCost: line.platformWholesaleUnitCost ?? before?.platformWholesaleUnitCost,
      };
    }),
  };
}
