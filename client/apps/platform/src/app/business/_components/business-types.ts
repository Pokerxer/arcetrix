export interface BusinessDocument {
  _id: string;
  name: string;
  contentType: string;
  size: number;
}

export interface Organization {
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
  deliveryLocations?: string[];
  branchCount?: number;
  monthlySpend?: number;
  beverageCategories?: string[];
  cacNumber?: string;
  requirements?: string;
  status: string;
  tier: string;
  effectiveTier?: string;
  reviewNote?: string;
  accountManager?: { firstName?: string; lastName?: string };
  membershipRole?: string;
  documents?: BusinessDocument[];
}

export interface RequestItem {
  _id?: string;
  /** Staff may add 'section' headings and 'note' rows; they carry text only. */
  lineType?: 'product' | 'section' | 'note';
  product?: string;
  image?: string;
  name: string;
  brand?: string;
  size?: string;
  packaging?: string;
  quantity: number;
  unit: string;
  specifications?: string;
  allowAlternatives?: boolean;
}

export interface ProcurementRequest {
  _id: string;
  title: string;
  status: string;
  statusHistory?: { status: string; at?: string; createdAt?: string }[];
  items: RequestItem[];
  deliveryDate?: string;
  deliveryAddress?: string;
  eventDate?: string;
  guests?: number;
  budget?: number;
  purpose?: string;
  notes?: string;
  allowPartial?: boolean;
  substitutionPreference?: string;
  packagingRequirements?: string;
  attachments?: BusinessDocument[];
  recurrence?: { frequency: 'weekly' | 'fortnightly' | 'monthly'; startDate: string };
  isTemplate?: boolean;
  updatedAt?: string;
}

export function businessLabel(value?: string) {
  if (!value) return '—';
  const label = value.replace(/_/g, ' ');
  return label[0].toUpperCase() + label.slice(1);
}

export function businessDate(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' }).format(date);
}

/** Product names display title-cased; stored names stay untouched. */
export function nameCase(value?: string) {
  return value?.replace(/(^|[\s\-–—·(])([a-z])/g, (_, separator, letter) => separator + letter.toUpperCase());
}

export const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' });
export const editOrganization = (organization: Organization) =>
  ['owner', 'admin'].includes(organization.membershipRole || '') &&
  ['draft', 'additional_information_required'].includes(organization.status);
export const writeRequests = (organization: Organization) =>
  organization.status !== 'suspended' && ['owner', 'admin', 'procurement_manager', 'purchasing_officer'].includes(organization.membershipRole || '');
