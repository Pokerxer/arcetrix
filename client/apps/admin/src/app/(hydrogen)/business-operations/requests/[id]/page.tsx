import RequestDetail from '@/app/shared/business-operations/request-detail';
import { readRequestQueueFilter, requestQueueHref, type RequestQueueParams } from '@/app/shared/business-operations/request-queue-logic';

export const metadata = { title: 'Business procurement request' };

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RequestQueueParams>;
}) {
  const [{ id }, filters] = await Promise.all([params, searchParams]);
  return <RequestDetail id={id} queueHref={requestQueueHref(readRequestQueueFilter(filters))} />;
}
