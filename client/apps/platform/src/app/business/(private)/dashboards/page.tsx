import { redirect } from 'next/navigation';
import { businessReturnPath } from '@/lib/business-return-path';

export default async function BusinessDashboardsPage({ searchParams }: {
  searchParams: Promise<{ organization?: string; invitation?: string }>;
}) {
  const params = await searchParams;
  const search = new URLSearchParams();
  for (const key of ['organization', 'invitation'] as const) {
    if (typeof params[key] === 'string') search.set(key, params[key]);
  }
  redirect(businessReturnPath(`/business/dashboards?${search}`) || '/business/dashboard');
}
