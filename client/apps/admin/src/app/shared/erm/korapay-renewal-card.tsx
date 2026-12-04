'use client';

// Prepay the ERM plan (+ add-ons) for 1/3/6/12 months through Korapay.
// Prices come from the server quote; this card never computes an amount.
// Rules: docs/superpowers/specs/RESUME-erm-korapay-billing.md

import { useEffect, useMemo, useState } from 'react';
import { Button } from 'rizzui/button';
import {
  KORAPAY_MONTH_OPTIONS,
  getKorapayQuote,
  startKorapayCheckout,
  verifyKorapayPayment,
  type ErmAddOnType,
  type ErmPlan,
  type ErmStatus,
  type KorapayQuote,
} from '@/services/erm.service';

const naira = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);
const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

const ADD_ON_LABELS: Record<ErmAddOnType, string> = {
  extra_shop: 'Extra shops',
  extra_warehouse: 'Extra warehouses',
};

function currentAddOns(status: ErmStatus): Record<ErmAddOnType, number> {
  const out: Record<ErmAddOnType, number> = { extra_shop: 0, extra_warehouse: 0 };
  for (const row of status.addOns || []) out[row.type] = row.purchased || 0;
  return out;
}

/** After Korapay redirects back with ?korapay=<reference>, confirm the payment. */
function useReturnedPayment(token: string) {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get('korapay');
    if (!reference) return;
    let cancelled = false;
    setMessage({ ok: true, text: 'Checking your payment…' });
    verifyKorapayPayment(reference, token)
      .then((result) => {
        if (cancelled) return;
        if (result.status === 'paid') {
          window.history.replaceState(null, '', window.location.pathname);
          window.location.reload();
        } else if (result.status === 'pending') {
          setMessage({ ok: false, text: 'Korapay has not confirmed this payment yet. Refresh this page in a minute; you will not be charged twice.' });
        } else {
          setMessage({ ok: false, text: 'We could not confirm this payment automatically. Contact support@drinksharbour.com with reference ' + reference + '.' });
        }
      })
      .catch((err: unknown) => !cancelled && setMessage({ ok: false, text: err instanceof Error ? err.message : 'Unable to check payment' }));
    return () => { cancelled = true; };
  }, [token]);
  return message;
}

export default function KorapayRenewalCard({
  plans,
  status,
  token,
}: {
  plans: ErmPlan[];
  status: ErmStatus;
  token: string;
}) {
  const sold = useMemo(() => plans.filter((p) => !['free_trial', 'custom'].includes(p.key)), [plans]);
  const [planKey, setPlanKey] = useState(
    sold.some((p) => p.key === status.plan) ? status.plan : sold[0]?.key ?? 'starter'
  );
  const [months, setMonths] = useState<number>(1);
  const [addOns, setAddOns] = useState(() => currentAddOns(status));
  const [quote, setQuote] = useState<KorapayQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const returned = useReturnedPayment(token);

  const plan = sold.find((p) => p.key === planKey);
  const canManage = status.canManageBilling === true;
  const selectedAddOns = plan?.addOnsAllowed ? addOns : {};

  useEffect(() => {
    if (!canManage || !planKey) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getKorapayQuote({ planKey, months, addOns: selectedAddOns }, token, controller.signal)
        .then((q) => { setQuote(q); setError(null); })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setQuote(null);
          setError(err instanceof Error ? err.message : 'Unable to price this plan');
        });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planKey, months, addOns.extra_shop, addOns.extra_warehouse, plan?.addOnsAllowed, token, canManage]);

  async function pay() {
    if (!quote || paying) return;
    setPaying(true);
    setError(null);
    try {
      const { authorizationUrl } = await startKorapayCheckout({ planKey, months, addOns: selectedAddOns }, token);
      window.location.assign(authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start payment');
      setPaying(false);
    }
  }

  return (
    <section className="space-y-5 rounded-xl border bg-white p-5" aria-labelledby="korapay-renewal-title">
      <div>
        <h2 id="korapay-renewal-title" className="text-lg font-semibold">Pay for your plan</h2>
        <p className="mt-1 text-sm text-gray-500">
          Pay by card or bank transfer through Korapay. Plans don&apos;t renew automatically — choose how many months to pay for.
        </p>
      </div>

      {returned && (
        <p role="status" className={`rounded-lg p-3 text-sm ${returned.ok ? 'bg-blue-50 text-blue-800' : 'bg-amber-50 text-amber-800'}`}>
          {returned.text}
        </p>
      )}

      {!canManage ? (
        <p className="text-sm text-gray-500">Only the business owner or an administrator can pay for the plan.</p>
      ) : (
        <>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Plan</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sold.map((p) => (
                <label key={p.key} className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 text-sm ${p.key === planKey ? 'border-primary ring-1 ring-primary' : ''}`}>
                  <span className="flex items-center gap-2">
                    <input type="radio" name="erm-plan" value={p.key} checked={p.key === planKey} onChange={() => setPlanKey(p.key)} />
                    <span className="font-medium">{p.label}</span>
                    {p.key === status.plan && <span className="text-xs text-gray-500">(current)</span>}
                  </span>
                  <span className="tabular-nums text-gray-600">{naira(p.priceMonthly)}/mo</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Months</legend>
            <div className="flex flex-wrap gap-2">
              {KORAPAY_MONTH_OPTIONS.map((m) => (
                <label key={m} className={`cursor-pointer rounded-lg border px-4 py-2 text-sm ${m === months ? 'border-primary ring-1 ring-primary' : ''}`}>
                  <input type="radio" className="sr-only" name="erm-months" value={m} checked={m === months} onChange={() => setMonths(m)} />
                  {m} {m === 1 ? 'month' : 'months'}
                </label>
              ))}
            </div>
          </fieldset>

          {plan?.addOnsAllowed && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Add-ons (per month)</legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(Object.keys(ADD_ON_LABELS) as ErmAddOnType[]).map((type) => (
                  <label key={type} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                    <span>{ADD_ON_LABELS[type]}</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={1}
                      inputMode="numeric"
                      value={addOns[type]}
                      onChange={(e) => setAddOns((prev) => ({ ...prev, [type]: Math.max(0, Math.min(20, Math.floor(Number(e.target.value) || 0))) }))}
                      className="w-20 rounded-md border px-2 py-1 text-right"
                      aria-label={`${ADD_ON_LABELS[type]} quantity`}
                    />
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {quote && (
            <div className="space-y-2 rounded-lg bg-gray-50 p-4 text-sm">
              {quote.lines.map((line) => (
                <div key={line.label} className="flex justify-between gap-3">
                  <span>{line.label}{line.quantity > 1 ? ` × ${line.quantity}` : ''}</span>
                  <span className="tabular-nums">{naira(line.monthly * line.quantity)}/mo</span>
                </div>
              ))}
              <div className="flex justify-between gap-3 border-t pt-2 text-base font-semibold">
                <span>Total for {quote.months} {quote.months === 1 ? 'month' : 'months'}</span>
                <span className="tabular-nums">{naira(quote.amount)}</span>
              </div>
              <p className="text-gray-600">
                {quote.appliesAs === 'extend'
                  ? `Added to your current plan: paid until ${day(quote.endsAt)}.`
                  : `Starts when you pay and runs until ${day(quote.endsAt)}.`}
                {quote.appliesAs === 'restart' && status.paidVia === 'korapay' && status.currentPeriodEnd && new Date(status.currentPeriodEnd) > new Date()
                  ? ' Changing plan or add-ons starts a new period now; unused time on the current one is not carried over.'
                  : ''}
              </p>
            </div>
          )}

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <Button onClick={() => void pay()} disabled={!quote || paying} isLoading={paying}>
            {quote ? `Pay ${naira(quote.amount)} with Korapay` : 'Pay with Korapay'}
          </Button>
        </>
      )}
    </section>
  );
}
