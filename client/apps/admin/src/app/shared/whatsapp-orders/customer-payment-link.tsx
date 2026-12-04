'use client';

import { useEffect, useState } from 'react';
import { PiCopy, PiLink } from 'react-icons/pi';
import { whatsappOrderService } from '@/services/whatsapp-order.service';

export default function CustomerPaymentLink({ id, token }: { id: string; token: string }) {
  const [url, setUrl] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    whatsappOrderService.customerPaymentLink(token, id)
      .then(({ url }) => { if (!controller.signal.aborted) setUrl(url); })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load the payment link.'); });
    return () => controller.abort();
  }, [id, token]);

  async function generate() {
    if (!token || busy) return;
    setError('');
    setBusy(true);
    try {
      setUrl((await whatsappOrderService.customerPaymentLink(token, id, true)).url);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not generate the payment link.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Link copied.');
    } catch {
      setFeedback('Select and copy the link from the field.');
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold"><PiLink aria-hidden /> Customer payment link</h2>
      <p className="text-sm text-gray-600">Share once. The customer signs in to pay their quotations and orders through KoraPay.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {url ? (
        <>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Customer payment URL" readOnly value={url} onFocus={event => event.currentTarget.select()}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-gray-200 px-3 text-sm" />
            <button type="button" onClick={() => void copy()} className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-semibold">
              <PiCopy aria-hidden /> Copy link
            </button>
          </div>
          {feedback && <p role="status" className="text-sm text-gray-600">{feedback}</p>}
        </>
      ) : (
        <button type="button" disabled={busy || (url === undefined && !error)} onClick={() => void generate()}
          className="min-h-11 rounded-lg bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? 'Generating…' : url === undefined && !error ? 'Checking for a link…' : 'Generate payment link'}
        </button>
      )}
    </section>
  );
}
