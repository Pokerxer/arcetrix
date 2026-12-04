import OrderBuilder from '@/app/shared/whatsapp-orders/order-builder';

export const metadata = { title: 'New WhatsApp order' };

export default async function CreateWhatsAppOrderPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const business = params.business === '1' || params.business === 'true';
  return <OrderBuilder business={business} />;
}
