'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { BusinessHeading, BusinessLink, BusinessSelect, Notice, panel, quietButton } from './BusinessUI';
import { createHref, organizationPath, requestPath, requestsHref } from './business-api';
import { businessLabel, writeRequests, type Organization, type ProcurementRequest } from './business-types';
import { useBusinessData } from './useBusinessData';
import RequestBuilder from './RequestBuilder';
import RequestSummary from './RequestSummary';

export default function RequestWorkspace({ requestId }: { requestId?: string }) {
  const router = useRouter();
  const query = useSearchParams();
  const organizationId = query.get('organization');
  const accounts = useBusinessData<Organization[]>(organizationId ? null : '/organizations');
  const account = useBusinessData<Organization>(organizationId ? organizationPath(organizationId) : null);
  const request = useBusinessData<ProcurementRequest>(organizationId && requestId ? requestPath(organizationId, requestId) : null);
  const organization = account.data;
  const row = request.data;

  if (!organizationId) return <>
    <BusinessHeading title="Create procurement request" description="Choose the organisation this request is for." back={requestsHref()} backLabel="Procurement requests" />
    <div className={`${panel} max-w-xl space-y-3`}>
      {accounts.loading && <p role="status">Loading organisations…</p>}
      {accounts.error && <>
        <Notice error message={accounts.error} />
        <button type="button" className={quietButton} onClick={accounts.reload}>Retry</button>
      </>}
      {accounts.data?.length === 0 && <>
        <p>Register your business before you start a procurement request.</p>
        <BusinessLink href="/business/register">Register your business</BusinessLink>
      </>}
      {accounts.data?.some(writeRequests) && <BusinessSelect label="Business organisation" value="" onChange={event => router.replace(createHref(event.target.value))}>
        <option value="" disabled>Choose an organisation</option>
        {accounts.data?.filter(writeRequests).map(item => <option key={item._id} value={item._id}>{item.tradingName || item.registeredName}</option>)}
      </BusinessSelect>}
      {accounts.data?.length && !accounts.data.some(writeRequests) ? <Notice message="Your business role can view requests. Contact the business owner for purchasing access." /> : null}
    </div>
  </>;

  return <>
    <BusinessHeading title={row?.title || (requestId ? 'Procurement request' : 'Create procurement request')}
      description={organization ? organization.tradingName || organization.registeredName : undefined} back={requestsHref(organizationId)} backLabel="Procurement requests" />
    {(account.loading || request.loading) && <p role="status">Loading procurement workspace…</p>}
    {(account.error || request.error) && <div className="space-y-3">
      <Notice error message={account.error || request.error || 'Could not load the request.'} />
      <button type="button" className={quietButton} onClick={() => { account.reload(); request.reload(); }}>Retry</button>
    </div>}
    {organization && !requestId && !writeRequests(organization) && <Notice error message="Your business role cannot create procurement requests." />}
    {organization && !requestId && writeRequests(organization) && <RequestBuilder key={organization._id} organization={organization} />}
    {organization && row && ((row.status === 'draft' && writeRequests(organization))
      ? <RequestBuilder key={row._id} organization={organization} initial={row} onRefresh={request.reload} />
      : <div className="space-y-4"><Notice message={businessLabel(row.status)} /><RequestSummary organization={organization} request={row} onRefresh={request.reload} /></div>)}
  </>;
}
