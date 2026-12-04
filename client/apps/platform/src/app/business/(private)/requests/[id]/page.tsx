import type { Metadata } from 'next';
import RequestWorkspace from '../../../_components/RequestWorkspace';

export const metadata: Metadata = { title: 'Business procurement request' };

export default async function BusinessRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RequestWorkspace requestId={id} />;
}
