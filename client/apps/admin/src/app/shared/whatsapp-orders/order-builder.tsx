'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import * as Icon from 'react-icons/pi';
import toast from 'react-hot-toast';
import { useAuthorization } from '@/hooks/use-authorization';
import { routes } from '@/config/routes';
import BuilderHeader from './builder-header';
import BuilderQuotationActions from './builder-quotation-actions';
import BuilderCustomerBar, { type CustomerDraft } from './builder-customer-bar';
import BuilderReviewPanel from './builder-review-panel';
import BuilderTotalsCard from './builder-totals-card';
import BuilderLineTable from './builder-line-table';
import BuilderCatalogModal from './builder-catalog-modal';
import BuilderScanDrawer from './builder-scan-drawer';
import BuilderTenantPicker from './builder-tenant-picker';
import { useBarcodeScanner } from '@/app/shared/point-of-sale/hooks/useBarcodeScanner';
import useBuilderLines from './use-builder-lines';
import DeliveryCard, { type DeliveryDraft } from './delivery-card';
import useDeliveryQuote from './use-delivery-quote';
import useCustomerContext from './use-customer-context';
import CustomerDeliveryOptions from './customer-delivery-options';
import { printOrderDocuments } from '@/utils/print/whatsapp-order-print';
import {
  whatsappOrderService, type BuilderLine, type ManualPrintLine, type WhatsAppQuotation,
} from '@/services/whatsapp-order.service';
import { getCurrencyCode, getCurrencyLocale } from '@/lib/currency-ngn';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
const DRAFT_KEY = 'dh:wa-builder-draft-v2';
const EMPTY_DELIVERY: DeliveryDraft = { address: '', lga: '', state: '', zipCode: '', country: 'Nigeria' };

const fmtNgn = (n: number) =>
  new Intl.NumberFormat(getCurrencyLocale(), { style: 'currency', currency: getCurrencyCode(), maximumFractionDigits: 0 }).format(n);

/** Idempotency key survives retries of the same submission (checkout pattern). */
function attemptKey(storageKey: string): string {
  let v = window.sessionStorage.getItem(storageKey);
  if (!v) {
    v = `wa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(storageKey, v);
  }
  return v;
}

interface DraftShape {
  customer: CustomerDraft;
  delivery: DeliveryDraft;
  lines: BuilderLine[];
}

function restoreQuotation(quote?: WhatsAppQuotation): DraftShape {
  const [firstName = '', ...names] = (quote?.customer.fullName ?? '').split(' ');
  return {
    customer: {
      firstName, lastName: names.join(' '), email: quote?.customer.email ?? '', phone: quote?.customer.phone ?? '',
      _id: quote?.customerAccount, quotationName: quote?.customer.fullName,
    },
    delivery: quote ? {
      address: quote.customer.addressLine1 ?? '', lga: quote.customer.city ?? '', state: quote.customer.state ?? '',
      country: quote.customer.country || 'Nigeria', zipCode: quote.delivery?.zipCode ?? '',
      pin: quote.delivery?.pin ? { ...quote.delivery.pin, manual: true } : undefined,
      feeOverride: quote.shippingFee == null ? '' : String(quote.shippingFee),
    } : EMPTY_DELIVERY,
    lines: quote?.lines.map((line, index) => ({
      ...line, key: `quote-line-${index}`, quantity: line.quantity ?? 0, preserveQuotePrice: line.lineType === 'product',
    })) ?? [],
  };
}

export default function OrderBuilder({ quotation, business = false }: { quotation?: WhatsAppQuotation; business?: boolean } = {}) {
  const { user } = useAuthorization() as unknown as { user: { token?: string } };
  const token = user?.token || '';

  const [initial] = useState(() => restoreQuotation(quotation));
  const editing = Boolean(quotation);
  const orderAttemptStorageKey = quotation ? `dh:wa-order-attempt:${quotation._id}` : 'dh:wa-order-attempt';
  const [customer, setCustomer] = useState(initial.customer);
  const [delivery, setDelivery] = useState(initial.delivery);
  const customerContext = useCustomerContext(token, customer._id);
  // Lines are owned by useBuilderLines (line mutators + live server-priced
  // preview). The draft below restores/saves through its setLines/lines.
  const {
    lines, setLines, addProductLine, addLines, addSection, addNote, remove, update, setQuantity, previewing,
  } = useBuilderLines(initial.lines, token);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ orderId: string; orderNumber: string; totalAmount: number } | null>(null);
  // Overlays mounted by Tasks 6–7 (catalogue modal, scan drawer).
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogMatch, setCatalogMatch] = useState<string>();
  const [scanOpen, setScanOpen] = useState(false);
  // Barcode wedge offer target — a scan opens the shared tenant picker for the
  // matched product (per-tenant offers resolve inside it).
  const [barcodeTarget, setBarcodeTarget] = useState<{ productId: string; productName: string } | null>(null);
  const [scanLookup, setScanLookup] = useState<string | null>(null);

  // ── Barcode wedge: hardware scanners type the code + Enter anywhere on the
  // page; the platform barcode endpoint returns data.product (verified in
  // server/controllers/product.controller.js getProductByBarcode). ──
  const handleBarcode = useCallback(async (code: string) => {
    if (!token || scanLookup) return;
    setScanLookup(code);
    try {
      const res = await fetch(`${API_URL}/api/products/barcode/${encodeURIComponent(code)}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
      });
      const body = (await res.json().catch(() => ({}))) as {
        success?: boolean; message?: string;
        data?: { product?: { _id?: string; name?: string } };
      };
      const product = body.data?.product;
      if (!body.success || !product?._id) {
        toast.error(body.message || `No product for barcode ${code}`, { duration: 5000 });
        return;
      }
      setBarcodeTarget({ productId: product._id, productName: product.name || '' });
    } catch {
      toast.error(`Barcode lookup failed for ${code}`, { duration: 5000 });
    } finally { setScanLookup(null); }
  }, [token, scanLookup]);
  useBarcodeScanner(handleBarcode);

  // ── sessionStorage draft (restore once on mount; save only after hydration) ──
  // The save effect must NOT run before the restore commits: on mount it would
  // write the initial empty state over the stored draft, and any remount (the
  // admin shell re-renders when the auth session loads) would then restore the
  // clobbered value. `hydrated` gates saving until the restore has committed.
  const [hydrated, setHydrated] = useState(editing);
  useEffect(() => {
    if (editing) return;
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as DraftShape;
        setCustomer(d.customer); setDelivery(d.delivery); setLines(d.lines || []);
      }
    } catch { /* ignore */ }
    setHydrated(true);
  }, [editing, setLines]);
  useEffect(() => {
    if (editing || !hydrated || created) return;
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ customer, delivery, lines })); } catch { /* ignore */ }
  }, [editing, hydrated, customer, delivery, lines, created]);

  const productLines = lines.filter((l) => l.lineType === 'product');
  const subtotal = productLines.reduce((s, l) => s + (l.unitPrice || 0) * l.quantity, 0);
  const deliveryQuote = useDeliveryQuote(delivery, subtotal, productLines.flatMap(line => line.tenantId ? [line.tenantId] : []), editing);
  const shippingFee = deliveryQuote.fee;
  const quotedDeliveryFee = deliveryQuote.hasFee ? shippingFee : null;
  const total = subtotal + shippingFee;
  const canQuote = Boolean(token && hydrated && !submitting && !previewing &&
    lines.length <= 200 && productLines.length && productLines.every(line =>
      (editing || line.subProductId) && line.productName?.trim() && Number.isSafeInteger(line.quantity) &&
      line.quantity > 0 && Number.isFinite(line.unitPrice) && (line.unitPrice ?? 0) > 0
    ) && (!editing || !delivery.feeOverride || deliveryQuote.hasFee));
  const outOfStockLines = productLines.filter(line => line.subProductId && line.availableStock === 0).length;
  const requiresCatalogueMatch = editing && productLines.some(line => line.productName && (!line.subProductId || !line.sizeId));
  const quotePriceMismatch = editing && productLines.some(line => line.preserveQuotePrice
    && line.checkoutUnitPrice != null && line.checkoutUnitPrice !== line.unitPrice);
  const canSubmit = Boolean(
    customer._id && customer.firstName.trim() && customer.lastName.trim() && customer.phone.trim() && customer.email.trim() &&
    delivery.address.trim() && delivery.state.trim() && delivery.lga.trim() &&
    productLines.length > 0 && token && !submitting && deliveryQuote.hasFee && Number.isSafeInteger(shippingFee) &&
    productLines.every((line) => line.subProductId && line.sizeId && line.unitPrice != null && line.availableStock !== 0
      && (!editing || !line.preserveQuotePrice || (line.checkoutUnitPrice === line.unitPrice && (line.availableStock ?? 0) >= line.quantity)))
  );

  const submit = useCallback(async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      // printLines: presentation layout in client line order; product entries
      // carry their index into the items array (only product lines are items).
      const productIndexByKey = new Map<string, number>();
      let idx = 0;
      for (const l of lines) if (l.lineType === 'product') productIndexByKey.set(l.key, idx++);
      const printLines: ManualPrintLine[] = lines.map((l) => ({
        lineType: l.lineType,
        name: l.lineType === 'product' ? '' : (l.productName || l.description || ''),
        description: l.description || '',
        productIndex: l.lineType === 'product' ? (productIndexByKey.get(l.key) ?? null) : null,
      }));
      const order = await whatsappOrderService.createOrder(token, {
        customer: { firstName: customer.firstName.trim(), lastName: customer.lastName.trim(), email: customer.email.trim(), phone: customer.phone.trim() },
        shipping: { address: delivery.address.trim(), city: delivery.lga, lga: delivery.lga, state: delivery.state, zipCode: delivery.zipCode, country: delivery.country,
          ...(delivery.pin ? { coordinates: { latitude: delivery.pin.lat, longitude: delivery.pin.lon } } : {}),
        },
        paymentMethod: 'bank_transfer',
        items: productLines.map((l) => ({ subProductId: l.subProductId!, productId: l.productId, sizeId: l.sizeId!, quantity: l.quantity, price: l.unitPrice! })),
        subtotal, shippingFee, total, shippingInfo: deliveryQuote.info,
        manualOrder: { originChannel: 'whatsapp', printLines, deliveryFeeOverride: deliveryQuote.override, customerId: customer._id, ...(business ? { customerType: 'business' as const } : {}) },
      }, attemptKey(orderAttemptStorageKey));
      sessionStorage.removeItem(orderAttemptStorageKey);
      if (!editing) sessionStorage.removeItem(DRAFT_KEY);
      setCreated({ orderId: (order as { _id: string })._id, orderNumber: order.orderNumber, totalAmount: order.totalAmount });
      toast.success(`Order ${order.orderNumber} created`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not create the order', { duration: 6000 });
    } finally { setSubmitting(false); }
  }, [canSubmit, submitting, lines, customer, delivery, subtotal, shippingFee, total, token, deliveryQuote.info, deliveryQuote.override, orderAttemptStorageKey, editing]);

  if (created) {
    return (
      <div className="mx-auto mt-8 max-w-2xl rounded-xl border border-gray-200 bg-white p-8 text-center shadow-sm">
        <Icon.PiCheckCircleBold size={52} className="mx-auto mb-3 text-green-600" />
        <h2 className="font-lexend text-xl font-bold text-gray-900">Order {created.orderNumber} created</h2>
        <p className="mt-1 text-sm text-gray-500">
          {fmtNgn(created.totalAmount)} · tenants have been alerted and can fulfil it.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link href={routes.eCommerce.orderDetails(created.orderId)}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            View order
          </Link>
          <Link href={`${routes.eCommerce.orderDetails(created.orderId)}#whatsapp-invoice`}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
            Issue invoice →
          </Link>
          <button onClick={() => printOrderDocuments(created.orderId, token, 'quotation')}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            Print quotation
          </button>
          <button onClick={() => printOrderDocuments(created.orderId, token, 'invoice')}
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            Print invoice
          </button>
          {editing ? (
            <Link href={`${routes.whatsappOrders.list}#saved-quotations`} className="rounded-lg px-4 py-2 text-sm font-semibold text-brand hover:bg-brand/5">Back to quotations</Link>
          ) : (
            <button onClick={() => { setCreated(null); setLines([]); setCustomer({ firstName: '', lastName: '', email: '', phone: '' }); setDelivery(EMPTY_DELIVERY); }}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-brand hover:bg-brand/5">
              Create another
            </button>
          )}
        </div>
      </div>
    );
  }

  const customerName = customer._id
    ? `${customer.firstName} ${customer.lastName}`.trim()
    : (customer.quotationName ?? `${customer.firstName} ${customer.lastName}`).trim();
  const customerStatus = customer._id && customer.email.trim() && customer.phone.trim()
    ? 'Saved marketplace customer'
    : 'Orders require a saved customer, email and phone';
  return (
    <div className="pb-24">
      <BuilderHeader title={business ? 'New business order' : quotation ? 'Edit quotation' : undefined} editing={editing} business={business}
        customerStatus={quotation ? `WAQ-${quotation._id.toUpperCase()}` : customerStatus} busy={submitting} canSubmit={canSubmit}
        onSubmit={submit}
        quotationActions={<BuilderQuotationActions original={quotation} token={token} disabled={!canQuote} draft={{
          customerId: customer._id ?? (editing ? null : undefined),
          customer: {
            fullName: customerName,
            email: customer.email, phone: customer.phone, addressLine1: delivery.address,
            city: delivery.lga, state: delivery.state, country: delivery.country,
          },
          lines: lines.map(({ lineType, productName, sizeName, tenantName, description, quantity, unitPrice, subProductId, productId, sizeId, tenantId }) =>
            ({ lineType, productName, sizeName, tenantName, description, quantity, unitPrice, subProductId, productId, sizeId, tenantId })),
          shippingFee: quotedDeliveryFee,
          delivery: { zipCode: delivery.zipCode, pin: delivery.pin && { lat: delivery.pin.lat, lon: delivery.pin.lon } },
        }} />} />
      <div className="grid min-w-0 grid-cols-1 gap-5 2xl:grid-cols-[minmax(0,1fr)_288px]">
        <fieldset disabled={submitting} className="min-w-0 space-y-5">
          <BuilderCustomerBar
            value={customer}
            editingQuotation={editing}
            liveLoyalty={customerContext.context?.customer}
            loyaltyLoading={customerContext.loading}
            loyaltyUnavailable={customerContext.failed}
            onChange={(next) => {
              if (customer._id && customer._id !== next._id) setDelivery(EMPTY_DELIVERY);
              setCustomer(next);
            }}
            token={token}
          />
          <BuilderLineTable lines={lines} previewing={previewing} editingQuotation={editing}
            onAddProduct={() => addProductLine({})} onAddSection={addSection} onAddNote={addNote}
            onOpenCatalog={() => setCatalogOpen(true)} onOpenScan={() => setScanOpen(true)}
            onMatchProduct={key => { setCatalogMatch(key); setCatalogOpen(true); }}
            onUpdate={update} onSetQuantity={setQuantity} onRemove={remove} />
          {outOfStockLines > 0 && (
            <p role="alert" className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <Icon.PiWarningBold className="mt-0.5 shrink-0" size={14} />
              {outOfStockLines === 1 ? '1 line is' : `${outOfStockLines} lines are`} out of stock. You can still save or send a quotation,
              but the order can&apos;t be created until {outOfStockLines === 1 ? 'it is' : 'they are'} restocked or removed.
            </p>
          )}
          {(requiresCatalogueMatch || quotePriceMismatch) && (
            <p className="px-1 text-xs text-gray-600">
              {requiresCatalogueMatch ? 'Match saved product lines to the catalogue before creating an order.'
                : 'Use the current order price on each changed line before creating an order.'}
            </p>
          )}
          {/* Totals under the lines table (SalesTotals placement), its own card. */}
          <div className="rounded-xl border border-gray-200 bg-white">
            <BuilderTotalsCard subtotal={subtotal} shippingFee={quotedDeliveryFee} total={total} editingQuotation={editing} />
          </div>
          <DeliveryCard value={delivery} onChange={setDelivery} quote={deliveryQuote} editingQuotation={editing}
            savedAddresses={<CustomerDeliveryOptions customer={customerContext} onApply={setDelivery} />} />
        </fieldset>
        <aside className="min-w-0 space-y-5 2xl:sticky 2xl:top-4 2xl:self-start">
          <BuilderReviewPanel customerName={customerName}
            customerPhone={customer.phone} productCount={productLines.length}
            unitCount={productLines.reduce((s, l) => s + l.quantity, 0)}
            subtotal={subtotal} shippingFee={quotedDeliveryFee} total={total}
            deliverySummary={delivery.state ? `${delivery.address} · ${delivery.lga}, ${delivery.state}` : ''} />
        </aside>
      </div>
      {/* Catalog (Task 6) + scan drawer / barcode wedge (Task 7) overlays */}
      <BuilderCatalogModal open={catalogOpen} onClose={() => { setCatalogMatch(undefined); setCatalogOpen(false); }} token={token}
        lines={lines}
        onAdd={selection => { addLines(selection, catalogMatch); setCatalogMatch(undefined); }} />
      <BuilderScanDrawer open={scanOpen} onClose={() => setScanOpen(false)} token={token}
        onAdd={(ls) => { addLines(ls); setScanOpen(false); }} />
      <BuilderTenantPicker open={Boolean(barcodeTarget)} onClose={() => setBarcodeTarget(null)} token={token}
        productId={barcodeTarget?.productId ?? null} productName={barcodeTarget?.productName ?? ''}
        onAdd={(ls) => { addLines(ls); setBarcodeTarget(null); }} />
      {scanLookup && (
        <div className="fixed bottom-6 right-6 z-[110] flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2.5 text-sm text-white shadow-lg">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          Looking up barcode <span className="font-mono">{scanLookup}</span>…
        </div>
      )}
    </div>
  );
}
