type BannerDevice = 'mobile' | 'tablet' | 'desktop';

export function viewportBannerDevice(): BannerDevice {
  const width = window.innerWidth;
  return width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
}

export function requestBannerDevice(headers: Pick<Headers, 'get'>): BannerDevice | undefined {
  const width = Number(headers.get('sec-ch-viewport-width') || headers.get('viewport-width'));
  if (width > 0) return width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
  const agent = headers.get('user-agent') || '';
  if (!agent) return undefined;
  if (/ipad|tablet|android(?!.*mobile)/i.test(agent)) return 'tablet';
  return /mobi|iphone|ipod/i.test(agent) ? 'mobile' : 'desktop';
}

export function bannerPlacementPath(placement: string, limit: number, device?: BannerDevice) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (device) query.set('device', device);
  return `/api/banners/placement/${encodeURIComponent(placement)}?${query}`;
}

/** Relay only banner context. Middleware derives the tenant from the public storefront host. */
export function bannerUpstreamHeaders(incoming: Pick<Headers, 'get'>, includeIdentity = false) {
  const outgoing = new Headers();
  const tenant = incoming.get('x-tenant-slug');
  if (tenant && /^[a-z0-9-]{1,63}$/.test(tenant)) outgoing.set('x-tenant-slug', tenant);
  if (includeIdentity) {
    const authorization = incoming.get('authorization');
    if (authorization) outgoing.set('authorization', authorization);
    const access = incoming.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith('dh_access='));
    if (access) outgoing.set('cookie', access);
  }
  return outgoing;
}
