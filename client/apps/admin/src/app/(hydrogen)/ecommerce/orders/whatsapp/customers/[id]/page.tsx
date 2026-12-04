import CustomerAccount from '@/app/shared/whatsapp-orders/customer-account';

export default async function CustomerAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerAccount key={id} id={id} />;
}
