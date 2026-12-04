'use client';

import ListingDetailsAccess from '../listing-details-access';
import SubProductsTable from './table';
import { useAuthorization } from '@/hooks/use-authorization';

export default function ListingAccessGate({ pageSize }: { pageSize: number }) {
  const { role, isLoading } = useAuthorization();
  if (isLoading) return <p role="status" className="text-sm">Loading listings…</p>;
  return role === 'tenant_staff'
    ? <ListingDetailsAccess />
    : <SubProductsTable pageSize={pageSize} />;
}
