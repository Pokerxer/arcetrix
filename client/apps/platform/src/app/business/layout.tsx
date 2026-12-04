import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import './business-print.css';

export default async function BusinessLayout({ children }: { children: ReactNode }) {
  if ((await headers()).has('x-tenant-slug')) notFound();
  return children;
}
