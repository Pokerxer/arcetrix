export interface BusinessQuote {
  _id: string;
  reference?: string;
  version: number;
  status: string;
  lines: {
    requestItem: string;
    productName: string;
    requestedName?: string;
    brand?: string;
    sizeName?: string;
    packaging?: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
    discountAmount: number;
    taxAmount: number;
    substitution?: { productName: string; sizeName?: string; reason?: string };
  }[];
  customer: { registeredName?: string; fullName?: string; addressLine1?: string; city?: string; state?: string };
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
  shippingFee: number;
  packagingFee: number;
  total: number;
  validUntil: string;
  estimatedDeliveryDate?: string;
  paymentTerms?: string;
  terms?: string;
  depositAmount: number;
  amountPaid: number;
  balance: number;
  paymentReference?: string;
  order?: { _id: string; orderNumber: string };
  receipts: { reference: string; amount: number; currency: string; paidAt: string }[];
}

export interface BusinessInvoice {
  orderNumber: string;
  invoiceNumber: string;
  paidAt: string;
  quote: BusinessQuote;
}
