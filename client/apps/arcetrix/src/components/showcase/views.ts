import { Armchair, Boxes, ChartNoAxesCombined, Monitor, PackageOpen, Smartphone, Store, Wine } from "lucide-react";
import { BUSINESS_SOLUTIONS } from "@/content/business-solutions";
import type { View } from "./Showcase";

const counter = { scene: "counter", icon: Store, alt: "Core point of sale with a receipt printer, shopping bag and payment terminal" } as const;
const stock = { scene: "warehouse", icon: Boxes, alt: "Core inventory screen beside a pallet of labelled cartons" } as const;
const cellar = { scene: "cellar", icon: Wine, alt: "Four bottles displayed on a tiered stand beside a gift box" } as const;

export const coreViews: View[] = [
  { ...counter, label: "Point of sale", caption: "See how staff record a sale", href: "/core/features/sell/#module-pos" },
  { ...stock, label: "Inventory", caption: "Track stock by location", href: "/core/features/stock/#module-inventory" },
  { scene: "reports", icon: ChartNoAxesCombined, label: "Analytics", alt: "Core sales dashboard, ledgers and a column chart", caption: "Explore your sales reports", href: "/core/features/money/#module-analytics" },
];

export const marketplaceViews: View[] = [
  { ...cellar, label: "For shoppers", caption: "How ordering works", href: "#shopping" },
  { scene: "dispatch", icon: PackageOpen, label: "For sellers", alt: "Packed cartons and bottles ready for collection", caption: "Compare seller payment options", href: "#commission" },
];

export const websiteViews: View[] = [
  { scene: "desktop", icon: Monitor, label: "Desktop", alt: "Form & Frame showroom website on a monitor and phone next to a terracotta chair", caption: "Sample showroom · Desktop and phone" },
  { scene: "mobile", icon: Smartphone, label: "Mobile", alt: "Mobile layout of the same showroom beside a chair and floor lamp", caption: "Sample showroom · Mobile layout" },
];

export const sectors = {
  retail: { ...counter, label: "Retail" },
  wholesale: { ...stock, label: "Wholesale" },
  showrooms: { scene: "lounge", icon: Armchair, label: "Showrooms", alt: "A furniture showroom with a lounge chair, floor lamp and side table" },
  beverage: { ...cellar, label: "Drinks" },
} as const;

export const solutionViews: View[] = BUSINESS_SOLUTIONS.map(({ id, name }) => ({
  ...sectors[id], href: `#${id}`, caption: `See how it works for ${name.toLowerCase()}`,
}));
