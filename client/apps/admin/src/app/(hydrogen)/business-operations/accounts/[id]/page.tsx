import AccountDetail from '@/app/shared/business-operations/account-detail';
export const metadata = { title: 'Review business account' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AccountDetail id={id} />;
}
