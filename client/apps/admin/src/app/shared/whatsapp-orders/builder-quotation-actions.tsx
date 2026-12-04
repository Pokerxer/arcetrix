'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { routes } from '@/config/routes';
import toast from 'react-hot-toast';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { PiCaretDown, PiFileText, PiFloppyDisk, PiFolderOpen, PiPrinter } from 'react-icons/pi';
import {
  whatsappOrderService,
  type WhatsAppQuotation,
  type WhatsAppQuotationDraft,
} from '@/services/whatsapp-order.service';
import QuotationPaymentLink from './quotation-payment-link';
import { printWhatsappQuotation } from '@/utils/print/whatsapp-order-print';

const buttonClass = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';

const itemClass = 'flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-gray-700 data-[focus]:bg-gray-100 disabled:opacity-50';

export default function BuilderQuotationActions({ token, draft, disabled, original }: {
  token: string;
  draft: WhatsAppQuotationDraft;
  disabled: boolean;
  original?: WhatsAppQuotation;
}) {
  const attempt = useRef<{ key: string; id: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ key: string; quote: WhatsAppQuotation } | null>(null);
  const key = JSON.stringify(draft);
  const initialKey = useRef(key);
  const savedQuote = saved ? (saved.key === key ? saved.quote : null) : (initialKey.current === key ? original : undefined);

  async function save() {
    if (saving || disabled || savedQuote || !token) return;
    setSaving(true);
    try {
      if (!original && attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
      const { quote } = original
        ? await whatsappOrderService.updateQuotation(token, original._id, saved?.quote.revision ?? original.revision ?? 0, draft)
        : await whatsappOrderService.saveQuotation(token, attempt.current!.id, draft);
      setSaved({ key, quote });
      toast.success(original ? 'Quotation updated' : 'Quotation saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save quotation');
    } finally {
      setSaving(false);
    }
  }

  function print() {
    if (savedQuote) {
      printWhatsappQuotation(savedQuote);
      return;
    }
    const subtotalMinor = draft.lines.reduce((sum, line) => line.lineType === 'product'
      ? sum + Math.round((line.unitPrice ?? 0) * 100) * (line.quantity ?? 0)
      : sum, 0);
    printWhatsappQuotation({
      ...draft, _id: '', createdAt: new Date().toISOString(), subtotal: subtotalMinor / 100,
      total: (subtotalMinor + Math.round((draft.shippingFee ?? 0) * 100)) / 100,
    });
  }

  return (
    <>
      <Menu>
        <MenuButton className={buttonClass}>
          <PiFileText size={16} aria-hidden /> Quotation <PiCaretDown size={12} aria-hidden />
        </MenuButton>
        <MenuItems anchor="bottom end" className="z-[100] w-52 rounded-xl border border-gray-200 bg-white p-1 shadow-lg [--anchor-gap:6px]">
          {!original && (
            <MenuItem disabled={disabled || saving || Boolean(savedQuote)}>
              <button type="button" disabled={disabled || saving || Boolean(savedQuote)} onClick={() => void save()} className={itemClass}>
                <PiFloppyDisk size={16} aria-hidden /> {saving ? 'Saving…' : savedQuote ? 'Quotation saved' : 'Save quotation'}
              </button>
            </MenuItem>
          )}
          <MenuItem disabled={disabled || saving}>
            <button type="button" disabled={disabled || saving} onClick={print} className={itemClass}>
              <PiPrinter size={16} aria-hidden /> Print quotation
            </button>
          </MenuItem>
          <MenuItem>
            <Link href={`${routes.whatsappOrders.list}#saved-quotations`} className={itemClass}>
              <PiFolderOpen size={16} aria-hidden /> Saved quotations
            </Link>
          </MenuItem>
        </MenuItems>
      </Menu>
      {original && (
        <button type="button" disabled={disabled || saving || Boolean(savedQuote)} onClick={() => void save()}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50">
          <PiFloppyDisk size={16} aria-hidden /> {saving ? 'Saving…' : saved && savedQuote ? 'Changes saved' : 'Save changes'}
        </button>
      )}
      {savedQuote && <QuotationPaymentLink key={`${savedQuote._id}:${savedQuote.revision ?? 0}`} quote={savedQuote} token={token} />}
    </>
  );
}
