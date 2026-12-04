import RequestDetail from '@/app/shared/business-operations/request-detail';
export const metadata = { title: 'Business procurement request' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RequestDetail id={id} />;
}
