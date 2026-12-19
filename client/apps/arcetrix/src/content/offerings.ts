// Copy for the three offering pages. Source of truth: context/arcetrix-core.md,
// context/drinksharbour.md, context/website-service.md. Keep the ownership split:
// Core = behind the scenes, DrinksHarbour = marketplace brand, website = client's own brand.

export type OfferingId = "core" | "drinksharbour" | "websites";

export interface Offering {
  id: OfferingId;
  number: string;
  kind: string;
  /** Short name used in the switcher and related cards. */
  name: string;
  title: [plain: string, emphasis: string];
  metaTitle: string;
  metaDescription: string;
  lede: string;
  primary: { label: string; href: string; external?: boolean };
  secondary: { label: string; href: string };
  facts: [term: string, detail: string][];
  features: { heading: [string, string]; intro: string; items: [string, string][] };
  steps: { heading: [string, string]; intro: string; items: [string, string][] };
  examples?: { heading: [string, string]; items: [string, string][] };
  note: string;
  summary: string;
  /** Homepage "What we offer" card: who owns this part of the customer experience. */
  tag: string;
  /** Homepage card: three short, concrete points. */
  highlights: [string, string, string];
}

const EMAIL = "contact@arcetrix.com";
const mail = (subject: string) => `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`;

export const OFFERINGS: Record<OfferingId, Offering> = {
  core: {
    id: "core",
    number: "01",
    kind: "Software",
    name: "Arcetrix Core",
    title: ["Arcetrix ", "Core"],
    metaTitle: "Arcetrix Core | POS, Inventory & Business Software",
    metaDescription: "POS, inventory, invoicing, accounting, CRM and staff software for retailers, wholesalers, showrooms, bars and restaurants. Every shop in one workspace.",
    lede: "The business management software owners and staff log into every day. Manage products, stock, sales and day-to-day operations in one workspace, from any web browser.",
    primary: { label: "Ask about Core", href: mail("Arcetrix Core") },
    secondary: { label: "What it covers", href: "#features" },
    facts: [
      ["Built for", "Retailers, wholesalers, showrooms, bars, restaurants and any business that manages products or takes orders."],
      ["How you get it", "A standalone subscription, with a workspace for each business."],
      ["Connects to", "A built-in shop POS, your own website and, for drinks sellers in Nigeria, DrinksHarbour."],
    ],
    features: {
      heading: ["Everything behind", "the counter."],
      intro: "Six areas, one workspace. Use the parts your business needs.",
      items: [
        ["Products and pricing", "Product details, images, sizes and variants, barcodes, and pricing by unit or pack."],
        ["Inventory and locations", "Stock by warehouse or shop, stock movements, and the availability each sales channel can use."],
        ["Sales and orders", "Quotations, sales orders, order status, invoicing and fulfilment."],
        ["Point of sale", "In-store sales and barcode scanning, with access scoped to the shop where staff work."],
        ["Customers and reporting", "Customer records, sales history, and reports that show owners the whole operation."],
        ["Staff and permissions", "Staff roles, with access to the locations and functions each person needs."],
      ],
    },
    steps: {
      heading: ["One record,", "every channel."],
      intro: "Core records which channel each sale came from and keeps stock right at every location.",
      items: [
        ["Set up products and stock", "Record products, prices, barcodes and stock at each shop and warehouse."],
        ["Choose what each channel shows", "Approve the products, prices and availability for the shop, your website and any marketplace you sell on."],
        ["Take orders anywhere", "Orders arrive from any channel. Core records the source and reserves stock at the right location."],
        ["Fulfil and report", "Staff fulfil orders in Core, availability updates across channels, and owners see it all in reports."],
      ],
    },
    examples: {
      heading: ["A workspace shaped", "to your business."],
      items: [
        ["Wholesaler", "Purchasing, inventory and invoicing."],
        ["Retailer", "Shop sales and online orders."],
        ["Showroom", "Catalogue, availability tracking and quotations."],
      ],
    },
    note: "Core works behind the scenes. Your customers buy in your shop, on your website or through a marketplace; your staff run it all in Core.",
    summary: "POS, inventory and business management software for retailers, wholesalers, showrooms, bars and restaurants.",
    tag: "Behind the scenes",
    highlights: ["Products, pricing and barcodes", "Stock across shops and warehouses", "Sales, invoicing and point of sale"],
  },
  drinksharbour: {
    id: "drinksharbour",
    number: "02",
    kind: "Marketplace",
    name: "DrinksHarbour",
    title: ["Drinks", "Harbour"],
    metaTitle: "DrinksHarbour | The beverage marketplace by Arcetrix",
    metaDescription: "DrinksHarbour is Arcetrix's beverage marketplace in Nigeria, where shoppers discover drinks and vendors reach new customers.",
    lede: "Our beverage marketplace, operating in Nigeria. Shoppers discover and buy drinks; beverage vendors reach customers beyond their own stores.",
    primary: { label: "Visit DrinksHarbour", href: "https://www.drinksharbour.com", external: true },
    secondary: { label: "Sell on DrinksHarbour", href: mail("Selling on DrinksHarbour") },
    facts: [
      ["For shoppers", "Browse drinks, choose sizes or packs, and order with support from DrinksHarbour."],
      ["For vendors", "Reach new customers with the catalogue, prices and stock you choose."],
      ["Run by Arcetrix", "Checkout, payments, order coordination and customer support."],
    ],
    features: {
      heading: ["Three roles,", "one marketplace."],
      intro: "Everyone knows who does what, from first browse to delivery.",
      items: [
        ["Shoppers", "Browse drinks, choose sizes or packs, place orders and get support through DrinksHarbour."],
        ["Vendors", "Choose the catalogue, prices and stock they offer, and fulfil orders from the locations that can serve them."],
        ["DrinksHarbour", "Runs the marketplace, checkout and payments, and coordinates orders and customer support."],
      ],
    },
    steps: {
      heading: ["How vendors", "sell here."],
      intro: "Vendors run their side in Arcetrix Core, the same software they use for the rest of the business.",
      items: [
        ["Keep products in Core", "Maintain product details, sizes, prices and stock in Arcetrix Core."],
        ["Publish a selection", "Choose what to offer on DrinksHarbour. Products, prices and fulfilment locations can differ from other channels."],
        ["Process orders in Core", "Marketplace orders arrive in Core alongside the rest of the business."],
        ["Shoppers stay with DrinksHarbour", "Shoppers buy from DrinksHarbour and get their order updates from it."],
      ],
    },
    note: "Vendors manage their marketplace catalogue in Arcetrix Core. DrinksHarbour is the brand shoppers buy from and hear from.",
    summary: "Our beverage marketplace in Nigeria, where shoppers discover drinks and vendors reach new customers.",
    tag: "Marketplace",
    highlights: ["Shoppers browse and order drinks", "Vendors choose catalogue, prices and stock", "Checkout, payments and support run by us"],
  },
  websites: {
    id: "websites",
    number: "03",
    kind: "Service",
    name: "Websites",
    title: ["Websites, ", "designed and managed."],
    metaTitle: "Website Design & Management for Small Business | Arcetrix",
    metaDescription: "Arcetrix designs, builds and manages branded websites under your own domain for businesses in any country, delivered remotely and connected to your Arcetrix Core workspace.",
    lede: "A hands-on service for businesses running Arcetrix Core, wherever they are. You get a website under your own brand and domain, built around how your business sells, and we keep it running. Delivered remotely.",
    primary: { label: "Start a website project", href: mail("Website project") },
    secondary: { label: "Site types", href: "#features" },
    facts: [
      ["Your brand", "Your name, your domain, and a customer journey suited to how you sell."],
      ["Fully managed", "Hosting, maintenance, content updates and agreed improvements."],
      ["Included", "Connected to your Arcetrix Core workspace for live products, prices and orders."],
    ],
    features: {
      heading: ["Built around", "how you sell."],
      intro: "Three kinds of site, and the ongoing care that keeps them right.",
      items: [
        ["Online stores", "Customers browse, buy and track orders under your brand and domain."],
        ["Wholesale catalogues", "Trade customers browse your range and send quote requests."],
        ["Showroom sites", "Customers explore products and finishes, then arrange a visit."],
        ["Hosting and maintenance", "We host the site and keep it secure, fast and up to date."],
        ["Content updates", "Send us changes to products, pages and offers; we make them."],
        ["Agreed improvements", "We plan and ship improvements with you as the business grows."],
      ],
    },
    steps: {
      heading: ["Connected to Core,", "from day one."],
      intro: "Every site runs on your Core workspace, so it always shows what your business has.",
      items: [
        ["Update in Core", "Change products, prices and availability in Arcetrix Core."],
        ["Your site follows", "The site shows what you approve for it, and nothing else."],
        ["Orders flow back", "Orders and quote requests from the site arrive in Core for your staff."],
        ["Customers hear from you", "Direct customers get updates through your own site and communications."],
      ],
    },
    examples: {
      heading: ["Two examples.", ""],
      items: [
        ["Beverage retailer", "Its own branded store powered by Core, while also listing a selection on DrinksHarbour."],
        ["Furniture showroom", "The site shows products, finishes and prices; enquiries and quotation requests arrive in Core."],
      ],
    },
    note: "The website is yours: your brand, your domain, your customers. Arcetrix designs and runs it for you.",
    summary: "Branded websites we design, build and manage on top of your Core workspace, for businesses in any country.",
    tag: "Your brand",
    highlights: ["Your name and your own domain", "Hosting, updates and improvements included", "Live connection to your Core workspace"],
  },
};

export const OFFERING_ORDER: OfferingId[] = ["core", "drinksharbour", "websites"];
