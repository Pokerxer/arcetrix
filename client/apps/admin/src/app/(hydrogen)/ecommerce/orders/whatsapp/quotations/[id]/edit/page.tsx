import EditQuotationView from '@/app/shared/whatsapp-orders/edit-quotation-view';

export default async function EditWhatsAppQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditQuotationView id={id} />;
}
