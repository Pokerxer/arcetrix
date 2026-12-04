import CustomerPayments from './customer-payments';

export default async function CustomerPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ reference?: string | string[] }>;
}) {
  const [{ slug }, { reference }] = await Promise.all([params, searchParams]);
  return <CustomerPayments key={slug} slug={slug} reference={typeof reference === 'string' ? reference : undefined} />;
}
