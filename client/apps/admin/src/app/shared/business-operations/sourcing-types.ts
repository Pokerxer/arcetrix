import type { Pagination } from './business-api';
import type { RequestItem } from './records';

export type Supplier = {
  _id: string;
  name: string;
  type: string;
  status: string;
  contactName?: string;
  email?: string;
  phone?: string;
  address?: string;
  categories?: string[];
  brands?: string[];
  coverage?: string[];
  paymentTerms?: string;
  minimumOrder?: number;
  leadDays?: number;
  authenticityEvidence?: string;
  notes?: string;
};

export type SupplierPage = Pagination & { suppliers: Supplier[] };

export type Offer = {
  supplierId?: string;
  tenantId?: string;
  subProductId?: string;
  sizeId?: string;
  warehouseId?: string;
  productId?: string;
  marketplaceAutomatic?: boolean;
  manualCost?: boolean;
  unitsPerRequested?: number;
  packSize?: number;
  availableQuantity?: number;
  allocatedQuantity?: number;
  minimumQuantity?: number;
  unitCost?: number;
  transportCost?: number;
  leadDays?: number;
  verifiedAt?: string;
  validUntil?: string;
  alternativeName?: string;
  alternativeSizeName?: string;
  reference?: string;
  notes?: string;
};

export type MarketplaceOffer = {
  tenantId: string;
  tenantName: string;
  subProductId: string;
  sizes: {
    sizeId: string;
    displayName: string;
    availableStock: number;
    packagingType?: string;
    unitsPerPack?: number;
    platformCostPrice?: number;
    packPlatformCostPrice?: number | null;
    packThreshold?: number | null;
    warehouses: { warehouseId: string; warehouseName?: string; availableStock: number }[];
  }[];
};

export type SourcingRecord = {
  __v: number;
  status: string;
  quotes: Offer[];
  proposedUnitPrice: number;
  sellingMarkupPercent?: number | null;
  taxPercent?: number | null;
  quotedName?: string | null;
  manualUnitCost?: number | null;
  manualPackSize?: number | null;
  packSizeOverride?: number | null;
  discountPercent?: number;
  packagingCost?: number;
  handlingCost?: number;
  processingCost?: number;
  minimumMarginPercent?: number;
  overrideReason?: string;
  notes?: string;
  pricing?: SourcingPricing;
};

export type SourcingPricing = {
  allocatedQuantity: number;
  procurementCost: number;
  transportationCost: number;
  landedCost: number;
  grossRevenue: number;
  netRevenue: number;
  discount?: number;
  grossProfit: number;
  grossMarginPercent?: number | null;
  markupPercent?: number | null;
  belowMinimum?: boolean;
  minimumUnitPrice?: number | null;
};

export type SourcingProduct = { _id: string; name: string; sku?: string };

export type SourcingLine = {
  itemId: string;
  lineType?: import('./records').LineType;
  requested: RequestItem;
  selectedProduct?: SourcingProduct;
  sourcing: SourcingRecord | null;
  marketplaceOffers: MarketplaceOffer[];
  recommendation?: SourcingRecommendation | null;
  vendorOptions?: SourcingVendorOption[];
  requestedPackSize?: number | null;
};

export type SourcingRecommendation = {
  quotes: Offer[];
  allocatedQuantity: number;
  status: 'available' | 'partial';
  proposedUnitPrice: number;
  procurementCost: number;
  unitsPerRequested?: number;
};

export type SourcingVendorOption = SourcingRecommendation & {
  tenantName: string;
  sizeName: string;
  packagingType?: string;
  warehouseName?: string;
};

export type SourcingWorkspaceData = { items: SourcingLine[]; editable?: boolean };
