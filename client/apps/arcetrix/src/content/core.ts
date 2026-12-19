// Content for the /core page, ported from the DrinksHarbour storefront's /erm page
// (client/apps/platform/src/app/erm) and rebranded to Arcetrix Core.
// Rules (context/company.md): Core is the software behind the scenes, never
// "DrinksHarbour software"; don't frame it as beverage-only; no live data from the
// DrinksHarbour/Core backends. Testimonials, live vendor/product counts, uptime and
// "60+ businesses" claims from the source page were deliberately NOT ported — add them
// back only with real, verifiable figures.
import * as Icon from "react-icons/pi";

type IconComp = React.ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;

export interface CoreModule {
  id: string;
  name: string;
  tagline: string;
  description: string;
  bullets: { text: string; benefit: string }[];
  screenshot: string;
  /** Caption shown under the screenshot on feature pages: what you do on this screen. */
  screenCaption: string;
  icon: IconComp;
  /** Which heading the row sits under on /core (see CORE_GROUPS). */
  group: CoreGroupId;
}

export type CoreGroupId = "sell" | "stock" | "money" | "people";

/** Module groups, in page order. Rows render under these headings; order inside a
 *  group follows CORE_MODULES. */
export const CORE_GROUPS: { id: CoreGroupId; eyebrow: string; title: string; intro: string }[] = [
  { id: "sell", eyebrow: "Sell", title: "Sell in the shop and online", intro: "Point of sale, orders, pricing, customers and online channels." },
  { id: "stock", eyebrow: "Stock & supply", title: "Keep the right stock in the right place", intro: "Inventory, valuation, locations, transfers, purchasing, suppliers and delivery." },
  { id: "money", eyebrow: "Money & insight", title: "Know where the money is", intro: "Invoicing, accounting, financial reports and store analytics." },
  { id: "people", eyebrow: "People", title: "Run the team", intro: "Staff access, attendance, shifts and performance reviews." },
];

export const CORE_MODULES: CoreModule[] = [
  {
    id: "analytics",
    name: "Store Analytics",
    tagline: "Know exactly where your money comes from",
    description:
      "Stop guessing. See revenue, best-sellers and customer trends on a single dashboard, so you can decide what to stock and how to price it.",
    bullets: [
      { text: "Revenue dashboards", benefit: "See daily, weekly and monthly sales at a glance" },
      { text: "Top-selling products", benefit: "Know what moves and what sits on the shelf" },
      { text: "Customer insights", benefit: "Understand who buys, when and how often" },
      { text: "Custom date reports", benefit: "Drill into any period for exact numbers" },
    ],
    screenshot: "/core/screenshots/analytics.png",
    screenCaption: "Review revenue and best-sellers, then drill into any date range.",
    group: "money",
    icon: Icon.PiChartLine,
  },
  {
    id: "inventory",
    name: "Inventory Management",
    tagline: "Never run out of what sells",
    description:
      "Track every item at every location. Get alerts before stock runs low, manage movements between warehouses, and keep your best sellers available.",
    bullets: [
      { text: "Real-time stock levels", benefit: "Know exactly what you have, and where, right now" },
      { text: "Low-stock alerts", benefit: "Get notified before you run out of best sellers" },
      { text: "Stock movements", benefit: "Track every item from receiving to shelf" },
      { text: "Expiry tracking", benefit: "Pull ageing stock before it expires" },
    ],
    screenshot: "/core/screenshots/inventory.png",
    screenCaption: "Check stock levels by location and flag low stock before it runs out.",
    group: "stock",
    icon: Icon.PiPackage,
  },
  {
    id: "pos",
    name: "Point of Sale",
    tagline: "Ring up sales at the counter",
    description:
      "A fast, simple POS built for busy shops and counters. Take cash, card, transfer and mobile payments, with access scoped to the shop where each cashier works.",
    bullets: [
      { text: "Product grid and barcode scan", benefit: "Find products by name or barcode" },
      { text: "Multi-payment checkout", benefit: "Accept cash, card, transfer or mobile" },
      { text: "Digital and printed receipts", benefit: "Customers get proof of purchase their way" },
      { text: "Cashier sessions", benefit: "End-of-day reconciliation that balances" },
    ],
    screenshot: "/core/screenshots/pos.png",
    screenCaption: "Scan or tap products to build a sale, then take payment.",
    group: "sell",
    icon: Icon.PiCreditCard,
  },
  {
    id: "sales",
    name: "Orders & Sales",
    tagline: "From quote to cash, tracked every step",
    description:
      "Manage the full order lifecycle: quotations, confirmations, fulfilment and returns. Core records which channel each order came from, so nothing gets lost.",
    bullets: [
      { text: "Order tracking", benefit: "See every order's status" },
      { text: "Quotation workflows", benefit: "Send professional quotes that convert to orders" },
      { text: "Returns and exchanges", benefit: "Handle returns without losing the customer" },
      { text: "Sales analytics", benefit: "Spot trends and seasonal patterns in your data" },
    ],
    screenshot: "/core/screenshots/sales.png",
    screenCaption: "Track each order from quotation to fulfilment or return.",
    group: "sell",
    icon: Icon.PiShoppingCart,
  },
  {
    id: "invoice",
    name: "Invoicing & Payments",
    tagline: "Invoice customers and track payments",
    description:
      "Create invoices, track who owes you, and reconcile payments without spreadsheet headaches.",
    bullets: [
      { text: "One-click invoicing", benefit: "Generate branded invoices from any order" },
      { text: "PDF and email delivery", benefit: "Send invoices directly to customers" },
      { text: "Payment tracking", benefit: "See who has paid and who owes at a glance" },
      { text: "Payment reminders", benefit: "Follow up on unpaid invoices without the awkwardness" },
    ],
    screenshot: "/core/screenshots/invoice.png",
    screenCaption: "Turn orders into invoices and see who has paid.",
    group: "money",
    icon: Icon.PiFileText,
  },
  {
    id: "purchases",
    name: "Purchasing & Reordering",
    tagline: "Restock before you run out",
    description:
      "Create purchase orders, manage suppliers and track incoming stock from one screen.",
    bullets: [
      { text: "Purchase orders", benefit: "Create and track POs to your suppliers" },
      { text: "Supplier management", benefit: "Compare prices and track supplier performance" },
      { text: "Goods receipt", benefit: "Confirm deliveries match your orders exactly" },
      { text: "Reorder suggestions", benefit: "Alerts when stock hits its reorder point" },
    ],
    screenshot: "/core/screenshots/purchases.png",
    screenCaption: "Raise purchase orders and confirm goods as they arrive.",
    group: "stock",
    icon: Icon.PiTruck,
  },
  {
    id: "warehouses",
    name: "Warehouses & Locations",
    tagline: "One dashboard, every location",
    description:
      "Manage stock across shops and warehouses from a single screen. Transfer inventory, track capacity and run location-level reports, however many outlets you have.",
    bullets: [
      { text: "Multi-location overview", benefit: "See all your locations on one screen" },
      { text: "Inter-warehouse transfers", benefit: "Move stock between locations with full traceability" },
      { text: "Capacity tracking", benefit: "Know when a warehouse is running out of space" },
      { text: "Location analytics", benefit: "Compare performance across your outlets" },
    ],
    screenshot: "/core/screenshots/warehouses.png",
    screenCaption: "Compare stock across shops and warehouses, then move it where it is needed.",
    group: "stock",
    icon: Icon.PiHouseLine,
  },
  {
    id: "contacts",
    name: "Customers & CRM",
    tagline: "Know your customers by name, not by number",
    description:
      "Build a customer directory with purchase history, preferences and notes. The CRM that helps you turn one-time buyers into regulars.",
    bullets: [
      { text: "Customer profiles", benefit: "See every customer's full history in one view" },
      { text: "Purchase history", benefit: "Know what each customer buys and how often" },
      { text: "Tags and segments", benefit: "Group customers for targeted promotions" },
      { text: "Notes and communication", benefit: "Never forget a conversation or preference" },
    ],
    screenshot: "/core/screenshots/contacts.png",
    screenCaption: "Look up a customer's history before you quote or follow up.",
    group: "sell",
    icon: Icon.PiUsers,
  },
  {
    id: "employees",
    name: "Staff Management",
    tagline: "The right access for the right people",
    description:
      "Manage your team with role-based access, departments and POS permissions. Every staff member sees exactly what they need, and nothing more.",
    bullets: [
      { text: "Role-based access", benefit: "Cashiers, managers and owners each get the right view" },
      { text: "Departments and positions", benefit: "Organise the team the way the business is run" },
      { text: "POS access", benefit: "Choose who can use the till, and at which shop" },
      { text: "Employee profiles", benefit: "Keep contacts and work details in one place" },
    ],
    screenshot: "/core/screenshots/employees.png",
    screenCaption: "Set what each staff member can see and do, and at which shop.",
    group: "people",
    icon: Icon.PiIdentificationBadge,
  },
  {
    id: "channels",
    name: "Online Channels",
    tagline: "Sell online without a second system",
    description:
      "Connect your own branded website to Core, and the DrinksHarbour marketplace if you sell drinks in Nigeria. Choose what each channel shows; online orders arrive in Core alongside the rest of the business.",
    bullets: [
      { text: "Your own website", benefit: "A branded site built and managed by Arcetrix" },
      { text: "DrinksHarbour listings", benefit: "Drinks sellers in Nigeria can offer a selection on the marketplace" },
      { text: "Per-channel pricing", benefit: "Set the products, prices and stock each channel shows" },
      { text: "One order queue", benefit: "Fulfil online orders from the same screen as the rest" },
    ],
    screenshot: "/core/screenshots/ecommerce.png",
    screenCaption: "Choose what each online channel shows and see orders arrive in one queue.",
    group: "sell",
    icon: Icon.PiStorefront,
  },
  {
    id: "pricing",
    name: "Pricing, Promotions & Loyalty",
    tagline: "The right price for every customer",
    description:
      "Keep separate price lists for retail, wholesale and resellers, and run coupons, promotions and loyalty cards from the same place the till reads its prices.",
    bullets: [
      { text: "Price lists", benefit: "Retail, wholesale and reseller prices side by side" },
      { text: "Coupons and discount codes", benefit: "Codes with usage tracking and expiry dates" },
      { text: "Promotions and buy X get Y", benefit: "Set up offers without touching every product" },
      { text: "Combos and loyalty cards", benefit: "Bundle products and reward repeat customers" },
    ],
    screenshot: "/core/screenshots/pricing.png",
    screenCaption: "Set retail, wholesale and reseller prices and run promotions from one place.",
    group: "sell",
    icon: Icon.PiTag,
  },
  {
    id: "valuation",
    name: "Stock Operations & Valuation",
    tagline: "Every movement counted, every item valued",
    description:
      "Receive, deliver, adjust and count stock with a record of every move, then see what your inventory is worth line by line, at cost and at retail.",
    bullets: [
      { text: "Receipts, deliveries and adjustments", benefit: "Every stock movement has a reference" },
      { text: "Scrap and physical counts", benefit: "Write off damage and reconcile shelf counts" },
      { text: "FIFO valuation", benefit: "Stock value at cost and at retail, per line" },
      { text: "Replenishment rules", benefit: "Reorder points that flag what to buy next" },
    ],
    screenshot: "/core/screenshots/valuation.png",
    screenCaption: "Count stock, record movements and see what your inventory is worth.",
    group: "stock",
    icon: Icon.PiStack,
  },
  {
    id: "transfers",
    name: "Stock Transfers",
    tagline: "Move stock between locations, on the record",
    description:
      "Send stock from a warehouse to a shop, or between shops, with each transfer tracked from draft to received, so both locations always agree on what moved.",
    bullets: [
      { text: "Location to location", benefit: "Move stock between warehouses and shops" },
      { text: "Status at every step", benefit: "Draft, pending, in transit, partial and completed" },
      { text: "Quantities and value", benefit: "See units and value for every transfer" },
      { text: "Who did what", benefit: "Each transfer records who created it" },
    ],
    screenshot: "/core/screenshots/transfers.png",
    screenCaption: "Send stock between locations and follow each transfer to receipt.",
    group: "stock",
    icon: Icon.PiArrowsLeftRight,
  },
  {
    id: "vendors",
    name: "Suppliers & Bills",
    tagline: "Know what you owe, and to whom",
    description:
      "Record supplier bills against purchase orders, track what is overdue, and handle supplier returns, so paying suppliers is never a guessing game.",
    bullets: [
      { text: "Supplier bills", benefit: "Bills linked to the orders they came from" },
      { text: "Overdue tracking", benefit: "See total owed and what is past due" },
      { text: "Supplier returns", benefit: "Send goods back and keep the balance right" },
      { text: "Supplier price lists", benefit: "Keep each supplier's agreed prices on file" },
    ],
    screenshot: "/core/screenshots/vendors.png",
    screenCaption: "Match supplier bills to their orders and track what is overdue.",
    group: "stock",
    icon: Icon.PiReceipt,
  },
  {
    id: "logistics",
    name: "Delivery & Dispatch",
    tagline: "From packed order to front door",
    description:
      "A dispatch board for your own deliveries: batch waiting orders into rider trips, follow them out the door, and see the cash riders have collected.",
    bullets: [
      { text: "Dispatch board", benefit: "Every order waiting to go out, in one list" },
      { text: "Rider trips", benefit: "Batch several orders onto one trip" },
      { text: "Rider availability", benefit: "See who is available, on a trip or off duty" },
      { text: "Cash with riders", benefit: "Track cash collected on delivery until it is settled" },
    ],
    screenshot: "/core/screenshots/logistics.png",
    screenCaption: "Batch waiting orders into rider trips and settle cash collected on delivery.",
    group: "stock",
    icon: Icon.PiMapTrifold,
  },
  {
    id: "accounting",
    name: "Accounting & Tax",
    tagline: "Books that keep up with the business",
    description:
      "Sales, purchases and POS takings post to your ledger as they happen. Collect from customers, pay suppliers and keep tax in order without re-typing anything.",
    bullets: [
      { text: "Journal entries and chart of accounts", benefit: "A full general ledger behind every sale" },
      { text: "Payments and batch payments", benefit: "Allocate money received or paid to invoices and bills" },
      { text: "Credit notes", benefit: "Refunds and returns recorded the right way" },
      { text: "Tax rates and tax summary", benefit: "See the VAT position for any period" },
    ],
    screenshot: "/core/screenshots/accounting.png",
    screenCaption: "Post payments to the ledger and keep tax in order without re-typing anything.",
    group: "money",
    icon: Icon.PiBooks,
  },
  {
    id: "reports",
    name: "Financial Reports",
    tagline: "Your numbers, ready when you need them",
    description:
      "Trial balance, profit and loss, balance sheet and general ledger for any period, straight from the same books your sales and purchases post to.",
    bullets: [
      { text: "Trial balance", benefit: "Check debits and credits for any period" },
      { text: "Profit and loss", benefit: "See what the business actually earned" },
      { text: "Balance sheet", benefit: "Assets, liabilities and equity at a glance" },
      { text: "Print and CSV export", benefit: "Share reports with your accountant" },
    ],
    screenshot: "/core/screenshots/reports.png",
    screenCaption: "Run the trial balance, profit and loss and balance sheet for any period.",
    group: "money",
    icon: Icon.PiChartPieSlice,
  },
  {
    id: "attendance",
    name: "Attendance & Shifts",
    tagline: "Who is in, who was late, and for how long",
    description:
      "Staff clock in at a kiosk, managers build the weekly roster from shift templates, and the attendance view shows who is on the clock, late or absent.",
    bullets: [
      { text: "Clock-in kiosk", benefit: "Staff punch in and out at the counter" },
      { text: "Live attendance", benefit: "On the clock, late and absent, as it happens" },
      { text: "Rosters and shift templates", benefit: "Build the week, then publish it" },
      { text: "Swaps and time off", benefit: "Handle shift swaps and leave requests" },
    ],
    screenshot: "/core/screenshots/attendance.png",
    screenCaption: "Check who is on the clock and build the week's roster from shift templates.",
    group: "people",
    icon: Icon.PiClock,
  },
  {
    id: "appraisals",
    name: "Performance Appraisals",
    tagline: "Reviews that actually happen",
    description:
      "Run review cycles from templates, let managers appraise their team, and collect feedback from colleagues, with every employee seeing their own reviews.",
    bullets: [
      { text: "Review cycles", benefit: "Launch appraisals for the whole team at once" },
      { text: "Templates", benefit: "Reuse the same questions cycle after cycle" },
      { text: "Manager and colleague feedback", benefit: "Reviews follow the reporting line" },
      { text: "My appraisals", benefit: "Each employee sees what needs their attention" },
    ],
    screenshot: "/core/screenshots/appraisals.png",
    screenCaption: "Launch review cycles and see which appraisals still need a response.",
    group: "people",
    icon: Icon.PiStar,
  },
];

/**
 * Plans and prices. SOURCE OF TRUTH: server/config/erm-plans.js (ERM_PLANS, ADD_ON_PRICES,
 * TRIAL_DAYS) — the figures Core billing actually charges. Copied 2026-12-04; when that
 * file changes, change this. Deliberately left out: the marketplace commission rate
 * (that is DrinksHarbour, not Core) and any "most popular"/discount claims.
 */
export interface CorePlan {
  name: string;
  /** Monthly price in naira; null = priced on request. */
  priceMonthly: number | null;
  summary: string;
  limits: string[];
  features: string[];
}

export const CORE_PLANS: CorePlan[] = [
  {
    name: "Starter",
    priceMonthly: 15000,
    summary: "One shop getting off spreadsheets.",
    limits: ["Up to 100 products", "1 staff user", "1 shop, 2 POS registers"],
    features: ["Inventory and orders", "Point of sale", "Sales and invoicing"],
  },
  {
    name: "Growth",
    priceMonthly: 35000,
    summary: "A growing shop with a small team.",
    limits: ["Up to 500 products", "3 staff users", "1 shop, 2 POS registers"],
    features: ["Everything in Starter", "Customers (CRM)", "Purchase orders"],
  },
  {
    name: "Pro",
    priceMonthly: 65000,
    summary: "A shop with its own warehouse.",
    limits: ["Up to 2,000 products", "10 staff users", "1 shop + 1 warehouse, 2 POS registers"],
    features: ["Everything in Growth", "Multi-location stock", "Advanced reports and API access"],
  },
  {
    name: "Enterprise",
    priceMonthly: 85000,
    summary: "Several outlets, no product or staff caps.",
    limits: ["Unlimited products", "Unlimited staff users", "2 shops + 1 warehouse, 4 POS registers"],
    features: ["Everything in Pro", "Advanced CRM", "Custom integrations and priority support"],
  },
  {
    name: "Venue",
    priceMonthly: 150000,
    summary: "Bars, lounges and restaurants.",
    limits: ["Unlimited products", "Unlimited staff users", "3 shops, 6 POS registers"],
    features: ["Real-time multi-register POS", "Table management and event booking", "Guest CRM and bar inventory"],
  },
  {
    name: "Custom",
    priceMonthly: null,
    summary: "Larger operations with their own requirements.",
    limits: ["Unlimited products and staff", "As many shops and warehouses as you need"],
    features: ["Everything in Enterprise", "Terms agreed with you"],
  },
];

/** Paid add-ons on Pro, Enterprise, Venue and Custom (server/config/erm-plans.js ADD_ON_PRICES). */
export const CORE_ADDONS: { name: string; priceMonthly: number }[] = [
  { name: "Extra shop", priceMonthly: 12000 },
  { name: "Extra warehouse", priceMonthly: 20000 },
];

export const CORE_TRIAL_DAYS = 14;

/** Static facts for the hero (replaces the source page's live counts — no backend calls). */
export const CORE_FACTS: { value: string; label: string; icon: IconComp }[] = [
  { value: "19", label: "Integrated modules", icon: Icon.PiGridFourBold },
  { value: "Multi-location", label: "Shops and warehouses", icon: Icon.PiMapPinBold },
  { value: "POS", label: "Built-in point of sale", icon: Icon.PiCreditCardBold },
  { value: "Browser access", label: "Phone, tablet or desktop", icon: Icon.PiDeviceMobileBold },
];

export const CORE_CAPABILITIES: { icon: IconComp; title: string; description: string }[] = [
  {
    icon: Icon.PiMapPinLine,
    title: "Multi-location",
    description: "Manage inventory, sales and staff across shops and warehouses on eligible plans.",
  },
  {
    icon: Icon.PiShieldCheck,
    title: "Roles & permissions",
    description: "Grant granular access so each team member sees only what they need, from cashier to owner.",
  },
  {
    icon: Icon.PiPlugsConnected,
    title: "Connected channels",
    description: "Choose which products and stock are available to your POS, your own website and, for drinks sellers in Nigeria, DrinksHarbour.",
  },
  {
    icon: Icon.PiArrowsClockwise,
    title: "Real-time sync",
    description: "Inventory, orders and sales update across POS, online channels and warehouses as they happen.",
  },
];

export const CORE_FAQS: { question: string; answer: string }[] = [
  {
    question: "Do I need technical skills to use Arcetrix Core?",
    answer:
      "No. Core is built for business owners and their staff, not IT specialists. If you can use a smartphone, you can use Core, and we help you get set up.",
  },
  {
    question: "Is Core only for beverage businesses?",
    answer:
      "No. Core works for retailers, wholesalers, showrooms, bars, restaurants and any business that manages products or takes orders. Beverage businesses use it, and so can you.",
  },
  {
    question: "Can I use Core outside Nigeria?",
    answer:
      "Yes. Core runs online in a web browser, so there is nothing to install wherever your business is. Outside Nigeria, Arcetrix invoices your workspace in US dollars at international prices. Businesses in Nigeria pay local prices in naira.",
  },
  {
    question: "Does Core work for bars and restaurants?",
    answer:
      "Yes. The Venue plan is built for bars, lounges and restaurants, with real-time multi-register POS, table management and event booking, guest CRM and bar inventory.",
  },
  {
    question: "Is there a free trial?",
    answer:
      "Eligible new workspaces in any country get a 14-day trial with up to 50 products, one staff user, one shop and two POS registers. Tell us what you sell and how your business works to get started.",
  },
  {
    question: "How do I pay?",
    answer:
      "Prepay for 1, 3, 6 or 12 months. Outside Nigeria, Arcetrix invoices your workspace in US dollars. In Nigeria, a workspace billing manager pays in naira from Settings → Billing. The workspace has a three-day grace period after the paid period ends, then switches to read-only until you renew.",
  },
  {
    question: "How do I get started?",
    answer:
      "Book a Core demo and tell us about your products, locations and sales workflow, whatever you sell. We help you choose a plan and set up a workspace for your business. Drinks sellers in Nigeria can also apply to sell on DrinksHarbour; it is optional.",
  },
  {
    question: "What happens to my data if I leave?",
    answer:
      "Your data is yours. We can export your products, customers and order history in standard formats.",
  },
  {
    question: "Does it work on my phone?",
    answer:
      "Yes. Core works on phone, tablet and desktop. The POS is designed for tablets and touchscreen counters.",
  },
  {
    question: "How does the POS handle different payment methods?",
    answer:
      "The POS takes cash, bank transfer, card and mobile payments. At the end of each cashier session, payments are reconciled so you know exactly what you collected.",
  },
  {
    question: "Can I manage multiple shop locations?",
    answer:
      "Yes. Pro and above support multi-location inventory and stock transfers. Each plan includes a different number of shops and warehouses, with extra locations available as paid add-ons.",
  },
];

/** Lowest published monthly price, for "from" anchors (homepage hero). */
export const CORE_FROM_PRICE = Math.min(
  ...CORE_PLANS.flatMap(({ priceMonthly }) => (priceMonthly === null ? [] : [priceMonthly])),
);

/**
 * "Every Core plan includes" on /pricing. Each line restates something already
 * published in CORE_FAQS or the billing notes — no new promises.
 */
export const CORE_PLAN_INCLUDES: { title: string; detail: string }[] = [
  { title: "Hosted for you", detail: "Core runs online. There is nothing to install or maintain." },
  { title: "Phone, tablet and desktop", detail: "Use Core in any web browser. The POS is designed for tablets and touchscreen counters." },
  { title: "Help getting set up", detail: "Arcetrix helps you choose a plan and set up your workspace." },
  { title: "Your data stays yours", detail: "We can export your products, customers and order history in standard formats." },
];

/**
 * "Connected across Core" on each feature page: modules from OTHER groups and how
 * they link to this group. Each line restates a module description above.
 */
export const CORE_CONNECTIONS: Record<CoreGroupId, { module: string; text: string }[]> = {
  sell: [
    { module: "inventory", text: "Shop and online sales draw on the same stock count at each location." },
    { module: "accounting", text: "Sales and POS takings post to your ledger as they happen." },
    { module: "logistics", text: "Waiting orders are batched into rider trips on the dispatch board." },
  ],
  stock: [
    { module: "sales", text: "Orders from every channel arrive in Core with their source recorded." },
    { module: "pricing", text: "The till reads prices and promotions from the same product records." },
    { module: "accounting", text: "Purchases post to your ledger as they happen." },
  ],
  money: [
    { module: "pos", text: "Cashier sessions reconcile the payments taken at the counter." },
    { module: "purchases", text: "Purchase orders lead to supplier bills you can track and pay." },
    { module: "valuation", text: "See what your inventory is worth, at cost and at retail." },
  ],
  people: [
    { module: "pos", text: "POS access is scoped to the shop where each cashier works." },
    { module: "warehouses", text: "Staff work across the shops and warehouses on your plan." },
    { module: "analytics", text: "See daily, weekly and monthly sales at a glance." },
  ],
};
