type WebsitePlan = {
  id: string;
  name: string;
  summary: string;
  buildPriceNgn: number;
  depositNgn: number;
  monthlyNgn: number;
  pages: number;
  catalogueEntries: number;
  careHours: number;
  features: readonly string[];
};

/** Arcetrix-managed website pricing. Only these plans are eligible for online deposits. */
export const WEBSITE_PLANS = [
  {
    id: "brand-site",
    name: "Brand Site",
    summary: "For businesses that need a clear online home and a place to capture enquiries.",
    buildPriceNgn: 450_000,
    depositNgn: 225_000,
    monthlyNgn: 45_000,
    pages: 5,
    catalogueEntries: 0,
    careHours: 1,
    features: ["Services and company pages", "Contact and WhatsApp enquiry paths", "Mobile layout and search setup"],
  },
  {
    id: "showroom",
    name: "Showroom",
    summary: "For retailers, wholesalers and showrooms that want customers to browse before asking for a quote.",
    buildPriceNgn: 750_000,
    depositNgn: 375_000,
    monthlyNgn: 75_000,
    pages: 8,
    catalogueEntries: 50,
    careHours: 2,
    features: ["Product browsing and filters", "Product enquiry or quote requests", "Visit enquiry and location information"],
  },
  {
    id: "online-store",
    name: "Online Store",
    summary: "For retailers ready to accept orders and payments through their own branded site.",
    buildPriceNgn: 1_200_000,
    depositNgn: 600_000,
    monthlyNgn: 120_000,
    pages: 10,
    catalogueEntries: 100,
    careHours: 4,
    features: ["Basket and customer checkout", "One supported payment gateway", "Order notifications and delivery rules"],
  },
] as const satisfies readonly WebsitePlan[];

export function formatNaira(amount: number) {
  return `₦${new Intl.NumberFormat("en-NG").format(amount)}`;
}
