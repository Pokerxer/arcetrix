import AccountsQueue from '@/app/shared/business-operations/accounts-queue';

export const metadata = { title: 'Business accounts' };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q, status, sort, page } = await searchParams;
  const filters = { q, status, sort, page };
  return <AccountsQueue key={JSON.stringify(filters)} initial={filters} />;
}
