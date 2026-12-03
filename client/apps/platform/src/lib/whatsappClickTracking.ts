'use client';

import { gtagEvent } from './gtag';

/**
 * Most real orders arrive on WhatsApp, not through checkout, so a click on any
 * wa.me link is the closest measurable signal of buying intent. It is intent,
 * not proof of an order: report it as `whatsapp_click`, never as a purchase.
 * Only the page path and link placement are sent — never the prefilled text,
 * which can contain product lists or customer details.
 */
const WHATSAPP_HOSTS = new Set(['wa.me', 'api.whatsapp.com', 'web.whatsapp.com']);

/**
 * True only for links that open a chat WITH a phone number (wa.me/234…,
 * api.whatsapp.com/send?phone=…). Share links (`wa.me/?text=…`, used by the
 * product/blog/referral share buttons) send a page to a friend, not to us, so
 * counting them would inflate the lead signal.
 */
export function isWhatsAppHref(href: string | null | undefined): boolean {
  if (!href) return false;
  try {
    const url = new URL(href);
    if (!WHATSAPP_HOSTS.has(url.hostname.toLowerCase())) return false;
    const phone = url.hostname.toLowerCase() === 'wa.me'
      ? url.pathname.replace(/\//g, '')
      : url.searchParams.get('phone') || '';
    return /^\+?\d{6,}$/.test(phone);
  } catch {
    return false;
  }
}

/** For WhatsApp opened by script (window.open), where no link is clicked. */
export function trackWhatsAppClick(placement: string, pathname?: string): void {
  try {
    gtagEvent('whatsapp_click', {
      contact_method: 'whatsapp',
      link_placement: placement,
      page_path: pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/'),
    });
  } catch {
    // Analytics must never block the visitor from opening WhatsApp.
  }
}

export function whatsappClickParams(anchor: Element, pathname: string) {
  const placement = anchor.closest('[data-wa-placement]')?.getAttribute('data-wa-placement')
    || (anchor.closest('footer') ? 'footer' : anchor.closest('header, nav') ? 'navigation' : 'page');
  return { contact_method: 'whatsapp', link_placement: placement, page_path: pathname };
}

/** One capture-phase listener for the whole document; returns its remover. */
export function installWhatsAppClickTracking(doc: Document = document): () => void {
  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    const anchor = target?.closest?.('a[href]');
    if (!anchor || !isWhatsAppHref(anchor.getAttribute('href'))) return;
    try {
      gtagEvent('whatsapp_click', whatsappClickParams(anchor, doc.location?.pathname || '/'));
    } catch {
      // Analytics must never block the visitor from opening WhatsApp.
    }
  };
  doc.addEventListener('click', onClick, true);
  return () => doc.removeEventListener('click', onClick, true);
}
