/** Keep the business continuation on the storefront through account creation. */
export function businessReturnPath(value: string | null): string | null {
  if (!value || !/^\/business\/(?:dashboards?|register|requests(?:\/(?:create|[a-f0-9]{24}))?)(?:\?|$)/.test(value)) return null;
  const url = new URL(value, 'https://business.local');
  const pathname = url.pathname === '/business/dashboards' ? '/business/dashboard' : url.pathname;
  const search = new URLSearchParams();
  const organization = url.searchParams.get('organization');
  const invitation = url.searchParams.get('invitation');
  if (organization && /^[a-f0-9]{24}$/.test(organization)) search.set('organization', organization);
  if (pathname === '/business/dashboard' && invitation && /^[a-f0-9]{32,128}$/.test(invitation)) search.set('invitation', invitation);
  if (pathname === '/business/requests') {
    const status = url.searchParams.get('status');
    const stage = url.searchParams.get('stage');
    if (url.searchParams.get('template') === 'true') search.set('template', 'true');
    else {
      if (status && /^[a-z_]{1,40}$/.test(status)) search.set('status', status);
      else if (stage && /^(drafts|quotations|payments|deliveries)$/.test(stage)) search.set('stage', stage);
      if (url.searchParams.get('recurring') === 'true') search.set('recurring', 'true');
    }
  }
  if (/^\/business\/requests\/[a-f0-9]{24}$/.test(pathname)) {
    const quote = url.searchParams.get('quote');
    const reference = url.searchParams.get('reference');
    if (quote && /^business-[a-f0-9-]{36}$/.test(quote)) {
      search.set('quote', quote);
      if (reference && /^dhm-[a-f0-9]{46}$/.test(reference)) search.set('reference', reference);
    }
  }
  return pathname + (search.size ? `?${search}` : '');
}

export function withBusinessReturnPath(path: string, returnTo: string | null): string {
  if (!returnTo) return path;
  return `${path}${path.includes('?') ? '&' : '?'}redirect=${encodeURIComponent(returnTo)}`;
}
