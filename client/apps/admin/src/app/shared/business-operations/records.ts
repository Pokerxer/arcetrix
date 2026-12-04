export type Attachment = { _id: string; name: string; contentType: string; size: number };
export type StatusEntry = { status?: string; at?: string; changedAt?: string; note?: string; actor?: string; tier?: string; previousTier?: string };

export type Organization = {
  _id: string;
  registeredName: string;
  tradingName?: string;
  category: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  state: string;
  city: string;
  branchCount?: number;
  monthlySpend?: number;
  beverageCategories?: string[];
  deliveryLocations?: string[];
  cacNumber?: string;
  requirements?: string;
  status: string;
  tier: string;
  reviewNote?: string;
  membershipExpiresAt?: string;
  accountManagerId?: string;
  createdAt: string;
  documents?: Attachment[];
  history?: StatusEntry[];
};

export type LineType = 'product' | 'section' | 'note';
/** Sections and notes are presentation rows: text only, never sourced or quoted. */
export const isProductItem = (item: { lineType?: LineType }) => !item.lineType || item.lineType === 'product';

export type RequestItem = {
  _id: string;
  lineType?: LineType;
  product?: string;
  name: string;
  brand?: string;
  size?: string;
  packaging?: string;
  quantity: number;
  unit: string;
  specifications?: string;
  allowAlternatives?: boolean;
};

export type ProcurementRequest = {
  _id: string;
  title: string;
  organization: { _id: string; registeredName: string } | string;
  status: string;
  allowedStatuses?: string[];
  acceptedQuote?: string | null;
  statusHistory?: StatusEntry[];
  items: RequestItem[];
  createdAt: string;
  updatedAt?: string;
  deliveryDate?: string;
  deliveryAddress?: string;
  eventDate?: string;
  guests?: number;
  budget?: number;
  purpose?: string;
  notes?: string;
  packagingRequirements?: string;
  allowPartial?: boolean;
  substitutionPreference?: string;
  recurrence?: { frequency: string; startDate: string };
  attachments?: Attachment[];
};

export type MembershipTier = {
  code: string;
  name: string;
  benefits?: string[];
  eligibility?: string;
  minimumCompletedSpend?: number;
  reviewPeriodDays?: number;
  expiryDays?: number;
  discountPercentage?: number;
  active?: boolean;
};

export const accountStatuses = [
  'draft', 'pending_verification', 'under_review', 'additional_information_required',
  'approved', 'rejected', 'suspended', 'walk_in',
];

export const requestStatuses = [
  'submitted', 'under_review', 'sourcing_in_progress', 'awaiting_supplier_quotations',
  'quotation_being_prepared', 'quotation_sent', 'customer_reviewing', 'revision_requested', 'quotation_rejected',
  'quotation_accepted', 'awaiting_payment', 'partially_paid', 'payment_confirmed',
  'procurement_in_progress', 'ready_for_dispatch', 'out_for_delivery', 'partially_delivered',
  'delivered', 'completed', 'cancelled', 'expired',
];
