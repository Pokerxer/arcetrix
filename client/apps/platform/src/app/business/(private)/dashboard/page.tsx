import type { Metadata } from 'next';
import BusinessDashboard from '../../_components/BusinessDashboard';

export const metadata: Metadata = { title: 'Business dashboard' };

export default function BusinessDashboardPage() { return <BusinessDashboard />; }
