import { headers } from 'next/headers';

/**
 * Forward the signing-in browser's user-agent and IP to the API.
 *
 * NextAuth calls the API from this Next server, so without this every admin
 * session in "Where you're signed in" reads "API client" with the server's IP.
 * The API believes these headers only when `x-client-forward-secret` matches
 * its own AUTH_CLIENT_FORWARD_SECRET (server/utils/clientContext.js), so both
 * apps must hold the same value (>= 32 chars). Unset here → nothing is sent.
 *
 * Display data only: the API never uses it for an auth decision. The IP comes
 * from the platform's proxy headers (on Vercel the edge sets them); a
 * self-hosted admin without a proxy could be fed a fake IP label, nothing more.
 */

const MIN_SECRET_LENGTH = 32;
const MAX_UA = 512;
const MAX_IP = 64;

function firstForwardedIp(value: string | null): string {
  if (!value) return '';
  return value.split(',')[0]?.trim() ?? '';
}

export async function clientForwardHeaders(): Promise<Record<string, string>> {
  const secret = process.env.AUTH_CLIENT_FORWARD_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return {};

  let incoming: Headers;
  try {
    // Throws outside a request scope (e.g. a build-time call): forward nothing.
    incoming = await headers();
  } catch {
    return {};
  }

  const userAgent = (incoming.get('user-agent') ?? '').slice(0, MAX_UA);
  const ip = (
    incoming.get('x-real-ip') ||
    firstForwardedIp(incoming.get('x-forwarded-for'))
  ).slice(0, MAX_IP);
  if (!userAgent && !ip) return {};

  const out: Record<string, string> = { 'x-client-forward-secret': secret };
  if (userAgent) out['x-client-user-agent'] = userAgent;
  if (ip) out['x-client-ip'] = ip;
  return out;
}
