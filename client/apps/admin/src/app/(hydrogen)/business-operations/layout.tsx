import type { ReactNode } from 'react';
import {
  PiBuildingsDuotone,
  PiClipboardTextDuotone,
  PiFileTextDuotone,
  PiPackageDuotone,
  PiStarDuotone,
  PiUsersThreeDuotone,
  PiWarehouseDuotone,
} from 'react-icons/pi';
import ModuleNavHeader from '@/app/shared/module-nav-header';
import { routes } from '@/config/routes';

const base = routes.businessOperations;
const tabs = [
  { label: 'Overview', href: base, icon: <PiBuildingsDuotone /> },
  { label: 'Accounts', href: `${base}/accounts`, icon: <PiUsersThreeDuotone /> },
  { label: 'Requests', href: `${base}/requests`, icon: <PiClipboardTextDuotone /> },
  { label: 'Suppliers', href: `${base}/suppliers`, icon: <PiWarehouseDuotone /> },
  { label: 'Membership', href: `${base}/memberships`, icon: <PiStarDuotone /> },
  { label: 'Quotations', href: `${base}/quotations`, icon: <PiFileTextDuotone /> },
  { label: 'Orders', href: `${base}/orders`, icon: <PiPackageDuotone /> },
];

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 -mt-2 min-h-screen bg-gray-50 dark:bg-gray-0 md:-mx-5 lg:-mx-6 3xl:-mx-8">
      <ModuleNavHeader brand="DrinksHarbour Business" brandHref={base} tabs={tabs} />
      <main className="mx-auto w-full max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
