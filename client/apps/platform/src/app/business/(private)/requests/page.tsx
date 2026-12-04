import type { Metadata } from 'next';
import BusinessRequests from '../../_components/BusinessRequests';

export const metadata: Metadata = { title: 'Business procurement requests' };

export default function BusinessRequestsPage() {
  return <BusinessRequests />;
}
