'use client';

export const dynamic = 'force-dynamic';

import { checkoutAttemptKey, finishCheckoutAttempt } from '@/lib/checkoutAttempt.mjs';
import React, { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import * as Icon from 'react-icons/pi';
import { API_URL } from '@/lib/api';
import { fetchWithAuth } from '@/lib/fetchWithAuth';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import type { GiftPayload } from '@/lib/giftCheckout';

// ─── Types ────────────────────────────────────────────────────────────────────

type Stage = 'verifying' | 'creating' | 'success' | 'error';

// ─── Main content (needs Suspense for useSearchParams) ───────────────────────

function VerifyContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { clearCartEverywhere } = useCart();
  const { isLoading: authLoading, isAuthenticated } = useAuth();

  const provider = searchParams.get('provider') === 'opay' ? 'opay' : 'korapay';
  const reference = searchParams.get('reference') || searchParams.get('trxref');

  const [stage, setStage] = useState<Stage>('verifying');
  const [errorMessage, setErrorMessage] = useState('');
  const [closed, setClosed] = useState(false);
  const processedRef = useRef<string | null>(null); // prevent double-run in strict mode / refresh

  useEffect(() => {
    if (authLoading) return;
    if (!reference) {
      setStage('error');
      setErrorMessage('No payment reference found in the URL.');
      return;
    }
    if (processedRef.current === reference) return;
    processedRef.current = reference;

    runVerification(reference);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference, provider, authLoading]);

  async function runVerification(ref: string) {
    try {
      // ── Idempotency: if this reference was already processed, go straight to
      //    the confirmation page without creating a duplicate order.
      const alreadyDone = localStorage.getItem(`ps_done_${ref}`);
      if (alreadyDone) {
        router.replace(`/order-confirmation?orderId=${alreadyDone}`);
        return;
      }

      // Match the browser's pending checkout to the gateway return.
      const pendingKey = `pendingPayment:${ref}`;
      const currentPending = localStorage.getItem(pendingKey);
      const pendingRaw = currentPending ??
        localStorage.getItem('pendingPayment') ??
        sessionStorage.getItem('pendingPayment');

      if (!pendingRaw) {
        throw new Error(`Checkout details were not found for payment reference ${ref}. If you paid, contact support with this reference.`);
      }

      const pending = JSON.parse(pendingRaw) as {
        reference: string;
        provider?: 'korapay' | 'opay';
        attemptKey?: string;
        guest?: boolean;
        formData: {
          customer: {
            firstName: string;
            lastName: string;
            email: string;
            phone: string;
          };
          shipping: {
            address: string;
            city: string;
            state: string;
            zipCode: string;
            country: string;
            coordinates?: { latitude: number; longitude: number };
          };
        };
        cartItems: any[];
        subtotal: number;
        shippingFee: number;
        shippingInfo?: Record<string, unknown> | null;
        total: number;
        couponCode?: string;
        /** Order-level gift object, stashed by the checkout page when the toggle is on. */
        gift?: GiftPayload;
        utmSource?: string;
        utmMedium?: string;
        utmCampaign?: string;
      };

      if (pending.reference !== ref || (pending.provider ?? 'korapay') !== provider) throw new Error('Payment reference does not match this checkout.');
      if (pending.guest && !pending.attemptKey) throw new Error('Guest checkout key is missing. Contact support with your payment reference.');

      const attemptKey = pending.attemptKey ?? checkoutAttemptKey(localStorage);
      const guestOptions = pending.guest
        ? { credentials: 'omit' as const, skipAuthHeader: true, skipAuthRefresh: true }
        : { skipAuthRefresh: true };
      const headers = { 'Idempotency-Key': attemptKey };
      setStage('verifying');
      const verifyRes = await fetchWithAuth(`${provider === 'opay' ? '' : API_URL}/api/payments/${provider}/verify/${encodeURIComponent(ref)}`, {
        ...guestOptions,
        headers,
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.success) {
        if (verifyData.retryCheckout === true) {
          finishCheckoutAttempt(localStorage, attemptKey);
          setClosed(true);
        }
        setErrorMessage(verifyData.message || 'Payment verification failed.');
        setStage('error');
        return;
      }
      const paymentInfo = verifyData.data;

      // ── Step 3: Create the order ─────────────────────────────────────────
      setStage('creating');

      const orderData = {
        customer: {
          firstName: pending.formData.customer.firstName,
          lastName: pending.formData.customer.lastName,
          email: pending.formData.customer.email,
          phone: pending.formData.customer.phone,
        },
        shipping: {
          address: pending.formData.shipping.address,
          // The server prices the delivery floor by LGA; without it every Abuja
          // order falls back to the coarser state rate.
          lga: (pending.formData.shipping as { lga?: string }).lga ?? pending.formData.shipping.city,
          city: pending.formData.shipping.city,
          state: pending.formData.shipping.state,
          zipCode: pending.formData.shipping.zipCode,
          country: pending.formData.shipping.country,
          coordinates: pending.formData.shipping.coordinates,
        },
        // Hint only — the server re-derives this from the gateway before saving.
        paymentMethod: paymentInfo.paymentMethod || 'bank_transfer',
        paymentDetails: {
          method: provider,
          // The gateway reference, which is what the charge.success webhook
          // matches the order on if this page never finishes.
          reference: paymentInfo.reference || ref,
          transactionId: paymentInfo.reference || ref,
          gatewayTransactionId: paymentInfo.transactionId,
          status: 'paid',
          paidAt: provider === 'opay' ? null : paymentInfo.paidAt || null,
          channel: paymentInfo.channel,
          amount: paymentInfo.amount,
        },
        items: pending.cartItems.map((item: any) => ({
          productId: item.selectedProductId || item.id || item._id,
          name: item.name,
          price: item.price,
          quantity: item.quantity || 1,
          sizeId: item.selectedSizeId || null,
          subProductId: item.selectedSubProductId || null,
          tenantId: item.selectedVendorId || null,
        })),
        subtotal: pending.subtotal,
        shippingFee: pending.shippingFee,
        // Carries baseFee — the pre-waiver delivery fee the server revalidates
        // the first-order waiver against. Dropping it makes a waived order look
        // like an under-quote and the order write rejects it, after the customer
        // has already paid.
        shippingInfo: pending.shippingInfo ?? null,
        total: pending.total,
        couponCode: pending.couponCode || undefined,
        // Pass the stashed gift through untouched — it was already validated
        // client-side at checkout; the server revalidates the same contract.
        ...(pending.gift ? { gift: pending.gift } : {}),
        utmSource: pending.utmSource || '',
        utmMedium: pending.utmMedium || '',
        utmCampaign: pending.utmCampaign || '',
        status: 'processing',
        paymentStatus: 'paid',
      };

      const orderRes = await fetchWithAuth(`${API_URL}/api/orders`, {
        ...guestOptions,
        method: 'POST',
        headers,
        body: JSON.stringify(orderData),
      });

      const orderResult = await orderRes.json();

      if (!orderRes.ok) {
        throw new Error(orderResult.message || 'Failed to create order after payment.');
      }

      const orderId =
        orderResult.data?.order?._id ||
        orderResult.data?.order?.id ||
        orderResult.order?._id ||
        orderResult.order?.id;

      if (!orderId) throw new Error('Order confirmation is unavailable. Retry using this payment reference.');
      if (orderResult.data?.guestAccessToken) {
        localStorage.setItem(`dh:guest-order:${orderId}`, orderResult.data.guestAccessToken);
      }

      localStorage.setItem(`ps_done_${ref}`, orderId);

      // ── Step 4: Clean up ─────────────────────────────────────────────────
      if (currentPending) localStorage.removeItem(pendingKey);
      else {
        localStorage.removeItem('pendingPayment');
        sessionStorage.removeItem('pendingPayment');
      }
      localStorage.removeItem('appliedCoupon');
      localStorage.setItem('customerEmail', pending.formData.customer.email);
      if (!pending.guest || !isAuthenticated) clearCartEverywhere();
      setStage('success');

      finishCheckoutAttempt(localStorage, attemptKey);
      router.replace(`/order-confirmation?orderId=${orderId}`);
    } catch (err: any) {
      console.error('Payment verification error:', err);
      setStage('error');
      setErrorMessage(err.message || 'An unexpected error occurred.');
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (stage === 'verifying' || stage === 'creating' || stage === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-green-50 to-white px-4">
        <div className="text-center max-w-sm">
          <div className="relative w-20 h-20 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full bg-green-100 animate-pulse" />
            <div className="relative w-20 h-20 rounded-full bg-green-500 flex items-center justify-center">
              {stage === 'success' ? (
                <Icon.PiCheckCircle size={40} className="text-white" />
              ) : (
                <div className="w-8 h-8 border-4 border-white/40 border-t-white rounded-full animate-spin" />
              )}
            </div>
          </div>

          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            {stage === 'verifying' && 'Verifying Payment…'}
            {stage === 'creating' && 'Confirming Order…'}
            {stage === 'success' && 'Payment Successful!'}
          </h1>
          <p className="text-gray-500 text-sm">
            {stage === 'verifying' && `Confirming your payment with ${provider === 'opay' ? 'OPay' : 'Korapay'}. Please wait.`}
            {stage === 'creating' && 'Creating your order. Please do not close this page.'}
            {stage === 'success' && 'Redirecting to your order confirmation…'}
          </p>

          {reference && (
            <p className="mt-4 text-xs text-gray-400">
              Reference: <span className="font-mono">{reference}</span>
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── Error state ─────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-red-50 to-white px-4">
      <div className="text-center max-w-md">
        <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <Icon.PiWarningCircle size={40} className="text-red-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-3">{closed ? 'Payment Link Ended' : 'Payment Issue'}</h1>
        <p className="text-gray-600 mb-2 text-sm leading-relaxed">{errorMessage}</p>
        {reference && (
          <p className="text-xs text-gray-400 mb-6">
            Reference: <span className="font-mono bg-gray-100 px-2 py-0.5 rounded">{reference}</span>
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {!closed && reference && <button
            onClick={() => {
              setStage('verifying');
              setErrorMessage('');
              if (reference) runVerification(reference);
            }}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-br from-red-700 to-red-900 text-white rounded-lg font-semibold hover:from-red-800 hover:to-red-950 transition-all shadow-md text-sm"
          >
            <Icon.PiArrowClockwise size={18} />
            Check Payment Again
          </button>}
          <a
            href={closed ? '/checkout' : '/shop'}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 border-2 border-gray-200 text-gray-700 rounded-lg font-semibold hover:border-gray-400 transition-colors text-sm"
          >
            <Icon.PiArrowLeft size={18} />
            {closed ? 'Back to Checkout' : 'Back to Shop'}
          </a>
        </div>
        <p className="mt-6 text-xs text-gray-400">
          If money was deducted, please contact{' '}
          <a href="/contact" className="underline">support</a>{' '}
          with your reference number.
        </p>
      </div>
    </div>
  );
}

// ─── Page export with Suspense (required for useSearchParams) ────────────────

export default function PaymentVerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-green-50 to-white">
          <div className="text-center">
            <div className="w-16 h-16 border-4 border-green-100 border-t-green-500 rounded-full animate-spin mx-auto mb-4" />
            <p className="text-gray-500 text-sm">Loading…</p>
          </div>
        </div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
