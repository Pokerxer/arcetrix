'use client';

import { PiArrowClockwise, PiBuildings, PiFolders, PiHeadset, PiPackage, PiStar, PiCaretDown } from 'react-icons/pi';
import { BusinessLink, Notice, panel, quietButton } from './BusinessUI';
import { createHref, organizationPath, requestPath, requestsHref } from './business-api';
import { businessLabel, editOrganization, writeRequests, type Organization, type ProcurementRequest } from './business-types';
import { useBusinessData } from './useBusinessData';
import BusinessTeam from './BusinessTeam';
import DashboardActions, { type DashboardQueues } from './DashboardActions';
import DashboardPurchasing from './DashboardPurchasing';
import { DashboardDeliveries, DashboardRecent, PurchasingMetrics, type DashboardDeliveryQueue } from './DashboardActivity';

interface BusinessMetrics {
  actions?: DashboardQueues;
  savedLists: number;
  requestCounts?: Record<string, number>;
  deliveries?: DashboardDeliveryQueue;
  activeRequests?: number;
  accountManager?: Organization['accountManager'];
  orders: { active: number; completed: number; totalPurchases: number };
}

const parcelStatuses = ['ready_for_dispatch', 'out_for_delivery', 'partially_delivered'];
const closedStatuses = new Set(['draft', 'completed', 'cancelled', 'expired', 'delivered', 'quotation_rejected']);

export default function OrganizationDashboard({ organization }: { organization: Organization }) {
  const orgId = organization._id;
  const overview = useBusinessData<BusinessMetrics>(`${organizationPath(orgId)}/overview`);
  const recent = useBusinessData<ProcurementRequest[]>(`${requestPath(orgId)}?template=false&limit=4`);
  const draft = useBusinessData<ProcurementRequest[]>(writeRequests(organization) ? `${requestPath(orgId)}?template=false&status=draft&limit=1` : null);
  const tiers = useBusinessData<{ code: string; name: string; benefits?: string[] }[]>('/membership-tiers');
  const tier = organization.effectiveTier || organization.tier;
  const membership = tiers.data?.find(item => item.code === tier);
  const tierName = membership?.name || businessLabel(tier);
  const manager = [overview.data?.accountManager?.firstName, overview.data?.accountManager?.lastName].filter(Boolean).join(' ');
  const approved = organization.status === 'approved';
  const canWrite = writeRequests(organization);
  const orders = overview.data?.orders;
  const application = editOrganization(organization);
  const counts = overview.data?.requestCounts || {};
  const activeRequests = overview.data?.activeRequests ?? Object.entries(counts).reduce((sum, [status, count]) => closedStatuses.has(status) ? sum : sum + count, 0);
  const pendingQuotes = overview.data?.actions?.quotes.total;
  const incoming = overview.data?.deliveries?.total ?? parcelStatuses.reduce((sum, status) => sum + (counts[status] || 0), 0);

  return <>
    <section className={`${panel} flex flex-col items-start justify-between gap-4 border-t-2 border-t-[#b20202] md:flex-row md:items-center`}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-red-50 text-[#b20202] sm:size-12"><PiBuildings aria-hidden className="size-6" /></span>
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold tracking-tight sm:text-2xl">{organization.tradingName || organization.registeredName}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-600">
            <span className={`rounded-full px-2.5 py-0.5 font-medium ${approved ? 'bg-emerald-50 text-emerald-800' : 'bg-zinc-100 text-zinc-800'}`}>{approved ? 'Verified business' : businessLabel(organization.status)}</span>
            <span>{businessLabel(organization.membershipRole)}</span>
          </div>
          {organization.reviewNote && <p className="mt-2 max-w-prose text-sm leading-6 text-zinc-700">{organization.reviewNote}</p>}
        </div>
      </div>
      <div className="flex max-w-full flex-wrap gap-2 md:max-w-[46%]">
        {application
          ? <BusinessLink href={`/business/register?organization=${encodeURIComponent(orgId)}`}>Continue application</BusinessLink>
          : canWrite && <BusinessLink href={createHref(orgId)}>{approved ? 'New procurement request' : 'Start a request draft'}</BusinessLink>}
        <button type="button" className={quietButton} disabled={overview.loading || recent.loading || draft.loading} onClick={() => {
          overview.reload();
          recent.reload();
          draft.reload();
        }}><PiArrowClockwise aria-hidden /> Refresh</button>
      </div>
    </section>

    <DashboardPurchasing organization={organization} draft={draft.data?.[0]} draftCount={overview.data?.requestCounts?.draft} />
    {draft.error && <div className="flex flex-wrap items-center gap-2"><Notice error message={draft.error} /><button type="button" className={quietButton} onClick={draft.reload}>Retry saved draft</button></div>}

    {['pending_verification', 'under_review'].includes(organization.status) && canWrite && <Notice message="You can prepare request drafts while your business application is under review." />}
    {overview.loading && <div role="status" className="grid grid-cols-2 gap-2 lg:grid-cols-4"><span className="sr-only">Loading dashboard totals…</span>{[0, 1, 2, 3].map(index => <div aria-hidden key={index} className="h-16 rounded-lg border border-zinc-200 bg-zinc-100 motion-safe:animate-pulse" />)}</div>}
    {overview.error && <div className="flex flex-wrap items-center gap-3"><Notice error message={overview.error} /><button type="button" className={quietButton} onClick={overview.reload}>Retry dashboard totals</button></div>}

    {orders && <PurchasingMetrics orgId={orgId} purchases={orders.totalPurchases}
      active={activeRequests} pendingQuotes={pendingQuotes} incoming={incoming} />}
    {overview.data?.actions && <DashboardActions orgId={orgId} queues={overview.data.actions} />}

    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 gap-4">
        {overview.data && <DashboardDeliveries orgId={orgId} queue={overview.data.deliveries} fallback={counts} />}
        <DashboardRecent orgId={orgId} rows={recent.data} loading={recent.loading} error={recent.error} retry={recent.reload} />
      </div>
      <div className="grid min-w-0 gap-4">
        {orders && <section className={panel} aria-labelledby="business-order-heading">
          <h2 id="business-order-heading" tabIndex={-1} className="flex scroll-mt-32 items-center gap-3 text-lg font-semibold"><PiPackage aria-hidden className="size-5 text-[#b20202]" />Order summary</h2>
          <dl className="mt-3 grid gap-2 text-sm">
            {[['In progress', orders.active], ['Completed', orders.completed]].map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3 border-b border-zinc-100 pb-2">
              <dt className="text-zinc-600">{label}</dt><dd className="break-words text-right font-semibold tabular-nums">{value}</dd>
            </div>)}
          </dl>
        </section>}
        <section className={panel} aria-labelledby="business-saved-heading">
          <h2 id="business-saved-heading" className="flex items-center gap-3 text-lg font-semibold"><PiFolders aria-hidden className="size-5 text-[#b20202]" />Saved procurement lists</h2>
          {overview.data && <p className="my-2 text-sm text-zinc-600">{overview.data.savedLists} saved</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <BusinessLink href={`${requestsHref(orgId)}&template=true`} tone="quiet">View saved lists</BusinessLink>
            <BusinessLink href={`${requestsHref(orgId)}&recurring=true`} tone="quiet">Recurring supply</BusinessLink>
          </div>
        </section>
        <section id="business-membership" className={panel} aria-label="Business membership">
          <h2 className="flex items-center gap-3 text-lg font-semibold"><PiStar aria-hidden className="size-5 text-[#b20202]" />Membership</h2>
          <p className="mt-2 text-sm font-semibold">{tierName}</p>
          {membership?.benefits?.length ? <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-zinc-600">{membership.benefits.map(benefit => <li key={benefit}>{benefit}</li>)}</ul> : null}
        </section>
      </div>
    </div>
    <div id="business-settings" className="space-y-3 scroll-mt-24">
      <details className={`${panel} group`}>
        <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
          Business settings <PiCaretDown aria-hidden className="size-4 shrink-0 text-[#b20202] group-open:rotate-180" />
        </summary>
        <dl className="mt-3 grid gap-3 border-t border-zinc-200 pt-4 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold">Registered name</dt><dd className="break-words text-zinc-600">{organization.registeredName}</dd></div>
          <div><dt className="font-semibold">Business category</dt><dd className="break-words text-zinc-600">{businessLabel(organization.category)}</dd></div>
          {organization.address && <div><dt className="font-semibold">Business address</dt><dd className="break-words text-zinc-600">{[organization.address, organization.city, organization.state].filter(Boolean).join(', ')}</dd></div>}
          {organization.deliveryLocations?.length ? <div><dt className="font-semibold">Delivery locations</dt><dd className="break-words text-zinc-600">{organization.deliveryLocations.join(' · ')}</dd></div> : null}
        </dl>
        <div className="mt-4"><BusinessLink href={application ? `/business/register?organization=${encodeURIComponent(orgId)}` : '/contact'} tone="quiet">{application ? 'Edit business application' : 'Ask us to update business details'}</BusinessLink></div>
      </details>
      <BusinessTeam organization={organization} />
    </div>
    <section className={`${panel} flex flex-wrap items-center justify-between gap-3`} aria-label="Procurement support">
      <div><h2 className="flex items-center gap-2 text-lg font-semibold"><PiHeadset aria-hidden className="size-5 text-[#b20202]" />Procurement support</h2>
        {manager && <p className="mt-1 text-sm text-zinc-600">Your account manager is {manager}.</p>}</div>
      <BusinessLink href="/contact" tone="quiet">Contact DrinksHarbour</BusinessLink>
    </section>
  </>;
}
