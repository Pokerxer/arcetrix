import type { DocumentModel } from '@/utils/print/doc-model';
import { COMPANY, fmtDate } from '@/utils/print/print-shared';
import { nameCase } from './ui';
import { isProductItem, type ProcurementRequest } from './records';

/** Printable procurement request — what staff hand to suppliers or keep on file. */
export function businessRequestDocument(request: ProcurementRequest): DocumentModel {
  const organization = typeof request.organization === 'object' && request.organization
    ? request.organization : undefined;
  return {
    kind: 'rfq',
    issuerScope: 'platform',
    companyName: COMPANY.name,
    department: 'Business Procurement',
    docTitle: 'Procurement Request',
    number: request._id,
    fileName: `procurement-request-${request._id}.pdf`,
    parties: [{
      heading: 'Requested by',
      name: organization?.registeredName || 'Business customer',
      lines: [],
    }],
    meta: [
      ['Created', fmtDate(request.createdAt)],
      ...(request.deliveryDate ? [['Requested delivery', fmtDate(request.deliveryDate)] as [string, string]] : []),
      ...(request.eventDate ? [['Event date', fmtDate(request.eventDate)] as [string, string]] : []),
      ...(request.guests != null ? [['Guests', String(request.guests)] as [string, string]] : []),
    ],
    table: {
      columns: [{ label: 'Product' }, { label: 'Size and packaging' }, { label: 'Quantity', align: 'right' }, { label: 'Alternatives' }],
      rows: request.items.map(item => !isProductItem(item) ? [
        item.lineType === 'section' ? { text: item.name, strong: true } : { text: item.name },
        { text: '' }, { text: '' }, { text: '' },
      ] : [
        { text: nameCase(item.name), sub: [nameCase(item.brand || ''), item.specifications].filter(Boolean).join(' · ') || undefined },
        { text: [item.size, item.packaging].filter(Boolean).join(' · ') || '—' },
        { text: [item.quantity, item.unit].filter(Boolean).join(' '), strong: true },
        { text: item.allowAlternatives ? 'Allowed' : 'No alternatives' },
      ]),
    },
    totals: [],
    sections: [
      ...(request.deliveryAddress ? [{ title: 'Delivery address', body: request.deliveryAddress }] : []),
      ...(request.purpose ? [{ title: 'Purpose', body: request.purpose }] : []),
      ...(request.packagingRequirements ? [{ title: 'Packaging requirements', body: request.packagingRequirements }] : []),
      ...(request.substitutionPreference ? [{ title: 'Substitution preference', body: request.substitutionPreference }] : []),
      ...(request.recurrence?.frequency ? [{ title: 'Recurring supply', body: `${request.recurrence.frequency}${request.recurrence.startDate ? ` from ${fmtDate(request.recurrence.startDate)}` : ''}` }] : []),
      ...(request.notes ? [{ title: 'Customer instructions', body: request.notes }] : []),
    ],
    signatures: [],
  };
}
