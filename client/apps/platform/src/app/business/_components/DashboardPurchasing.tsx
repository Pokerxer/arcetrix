'use client';

import { PiArrowRight, PiClipboardText, PiShoppingBag, PiUploadSimple } from 'react-icons/pi';
import { useProcurement } from '@/context/ProcurementContext';
import Link from 'next/link';
import { useEffect } from 'react';
import { createHref, requestHref, requestsHref } from './business-api';
import { businessDate, writeRequests, type Organization, type ProcurementRequest } from './business-types';

export default function DashboardPurchasing({ organization, draft, draftCount }: {
  organization: Organization;
  draft?: ProcurementRequest;
  draftCount?: number;
}) {
  const procurement = useProcurement();
  const id = organization._id;
  const canWrite = writeRequests(organization);
  const selectOrganization = procurement?.selectOrganization;
  const selectable = procurement?.organizations.some(org => org._id === id);
  useEffect(() => {
    if (selectable) selectOrganization?.(id);
  }, [id, selectable, selectOrganization]);
  const count = procurement?.organization?._id === id ? procurement.items.length : 0;
  const list = `${createHref(id)}&import=procurement`;
  const actions = [
    { title: 'Browse Products', description: 'Explore the catalogue', Icon: PiShoppingBag, href: '/shop' },
    ...(canWrite ? [
      { title: 'Procurement list', description: count === 1 ? '1 item' : `${count} items`, Icon: PiClipboardText, href: list },
      { title: 'Upload Purchasing List', description: 'Scan a photo or document', Icon: PiUploadSimple, href: `${createHref(id)}#procurement-upload` },
    ] : []),
  ];

  return <section aria-label="Purchasing shortcuts" className="space-y-3">
    <div className="grid gap-2 sm:grid-cols-3">
      {actions.map(({ title, description, Icon, href }) => <Link key={title} href={href}
        className="group grid min-h-16 min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-zinc-200 bg-white p-3 hover:border-red-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#b20202]">
        <Icon aria-hidden className="size-5 text-[#b20202]" />
        <span><span className="block text-sm font-semibold group-hover:text-[#b20202]">{title}</span><span className="mt-0.5 block text-xs text-zinc-600">{description}</span></span>
        <PiArrowRight aria-hidden className="size-4 text-[#b20202]" />
      </Link>)}
    </div>
    {canWrite && draft && <div className="flex flex-wrap items-center gap-x-4 rounded-lg border border-zinc-200 bg-white px-3">
      <Link href={requestHref(id, draft._id)} className="group flex min-h-12 min-w-0 flex-1 basis-52 flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#b20202]">
        <span className="font-semibold text-[#b20202] group-hover:underline">Resume draft</span>
        <span className="min-w-0 flex-1 break-words text-zinc-900">{draft.title || 'Untitled request'}</span>
        {draft.updatedAt && <span className="text-xs text-zinc-600">Updated {businessDate(draft.updatedAt)}</span>}
        <PiArrowRight aria-hidden className="size-4 shrink-0 text-[#b20202]" />
      </Link>
      {!!draftCount && draftCount > 1 && <Link href={`${requestsHref(id)}&stage=drafts`} className="inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-[#b20202] hover:underline focus-visible:outline-2 focus-visible:outline-[#b20202]">
        View all {draftCount} drafts
      </Link>}
    </div>}
  </section>;
}
