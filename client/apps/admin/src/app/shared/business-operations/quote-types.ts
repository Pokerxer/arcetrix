export type Quote = {
  _id: string;
  reference: string;
  request: string;
  organization: string;
  version: number;
  status: string;
  createdAt: string;
  lines: {
    requestItem: string;
    productName: string;
    /** What the customer asked for, when staff quoted the line under another name. */
    requestedName?: string;
    sizeName?: string;
    packaging?: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
    discountAmount: number;
    taxAmount: number;
    substitution?: { productName: string; sizeName?: string; reason?: string };
  }[];
  customer: { registeredName: string; fullName: string; addressLine1: string; city: string; state: string; email?: string; phone?: string };
  subtotal: number;
  shippingFee: number;
  packagingFee: number;
  taxAmount: number;
  discountTotal: number;
  total: number;
  validUntil: string;
  estimatedDeliveryDate?: string;
  paymentTerms?: string;
  terms?: string;
  depositAmount: number;
  amountPaid: number;
  balance: number;
  responseReason?: string;
  paymentReference?: string;
  order?: { _id: string; orderNumber: string };
  receipts: { reference: string; amount: number; currency: string; paidAt: string }[];
};

export type Invoice = { orderNumber: string; invoiceNumber: string; paidAt: string; orderStatus?: string; paymentStatus?: string; quote: Quote };
