import RequestsQueue from '@/app/shared/business-operations/requests-queue';

export const metadata = { title: 'Business procurement requests' };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q, status, stage, recurring, page } = await searchParams;
  const filters = { q, status, stage, recurring, page };
  return <RequestsQueue key={JSON.stringify(filters)} initial={filters} />;
}
