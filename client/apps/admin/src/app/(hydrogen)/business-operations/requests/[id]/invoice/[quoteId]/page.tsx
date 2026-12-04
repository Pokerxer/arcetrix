import BusinessInvoice from '@/app/shared/business-operations/invoice';
export const metadata = { title: 'Business invoice' };
export default async function Page({ params }: { params: Promise<{ id: string; quoteId: string }> }) {
  const { id, quoteId } = await params;
  return <BusinessInvoice requestId={id} quoteId={quoteId} />;
}
