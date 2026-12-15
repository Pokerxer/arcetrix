"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { PiCaretDown, PiEnvelope } from "react-icons/pi";
import { useTenant } from "@/context/TenantContext";
import { API_URL } from "@/lib/api";
import PreferredSourceButton from "@/components/Analytics/PreferredSourceButton";

type FooterMode = "home" | "standard" | "editorial" | "checkout";
type FooterLink = { label: string; href: string };

const DELIVERY = { label: "Shipping & Delivery", href: "/shipping-info" };
const RETURNS = { label: "Returns & Refunds", href: "/returns" };
const TRACKING = { label: "Order Tracking", href: "/order-tracking" };
const CONTACT = { label: "Contact Us", href: "/contact" };
const PRIVACY = { label: "Privacy Policy", href: "/privacy-policy" };
const TERMS = { label: "Terms of Service", href: "/terms" };
const LEGAL_LINKS = [PRIVACY, TERMS, { label: "Cookie Policy", href: "/cookie-policy" }];

const HOME_SUPPORT_LINKS = [DELIVERY, RETURNS, TRACKING, CONTACT];
const SUPPORT_LINKS = [
  { ...DELIVERY, label: "Delivery" },
  { ...RETURNS, label: "Returns" },
  { ...TRACKING, label: "Track Order" },
  { ...CONTACT, label: "Contact" },
];
const CHECKOUT_LINKS = [
  { ...CONTACT, label: "Help" },
  { ...RETURNS, label: "Returns" },
  { ...PRIVACY, label: "Privacy" },
  { ...TERMS, label: "Terms" },
];

const SHOP_TOP_LINKS = [
  { label: "All Products", href: "/shop" },
  { label: "Drinks A–Z", href: "/catalogue" },
  { label: "VIP Membership", href: "/vip-signup" },
  { label: "New Arrivals", href: "/new-arrivals" },
  { label: "On Sale", href: "/deals" },
  { label: "Bulk & Case Buying", href: "/bulk-drinks" },
  { label: "For Business", href: "/business" },
];
const SHOP_BOTTOM_LINKS = [
  { label: "All Categories", href: "/categories" },
  { label: "All Brands", href: "/brands" },
];

// The filtered shop URLs are canonical for category shortcuts. Keep SSR fallbacks published.
const FALLBACK_CATEGORY_LINKS = [
  { label: "Scotch Whisky", href: "/shop?category=scotch" },
  { label: "Red Wine", href: "/shop?category=red-wine" },
  { label: "Champagne", href: "/shop?category=champagne" },
  { label: "Tequila", href: "/shop?category=tequila" },
];
const OCCASION_LINKS = [
  { label: "Shop by Occasion", href: "/occasions" },
  { label: "Wedding Drinks", href: "/occasions/weddings" },
  { label: "Party Drinks", href: "/occasions/house-parties" },
  { label: "Drinks Gifts", href: "/occasions/gifting" },
  { label: "Corporate Events", href: "/occasions/corporate" },
];
const COMPANY_LINKS = [
  { label: "About Us", href: "/about" },
  { label: "Vendors", href: "/vendors" },
  { label: "Business Software", href: "/erm" },
  { label: "Blog", href: "/blog" },
  { label: "Careers", href: "/careers" },
  { label: "Sustainability", href: "/sustainability" },
  { label: "Facebook", href: "https://facebook.com/drinksharbour" },
  { label: "Instagram", href: "https://instagram.com/drinksharbour" },
  { label: "Twitter / X", href: "https://twitter.com/drinksharbour" },
  { label: "YouTube", href: "https://youtube.com/drinksharbour" },
  { label: "TikTok", href: "https://tiktok.com/@drinksharbour" },
];
const MORE_HELP_LINKS = [
  { label: "Authenticity Guarantee", href: "/authenticity-guarantee" },
  { label: "Abuja Delivery", href: "/delivery/abuja" },
  { label: "Lagos Delivery", href: "/delivery/lagos" },
  { label: "FAQs", href: "/faqs" },
  { label: "My Account", href: "/my-account" },
  { label: "Email Support", href: "mailto:support@drinksharbour.com" },
  {
    label: "WhatsApp Support",
    href: `https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_PHONE || "2347048004020"}`,
  },
];

const ACCENT = "h-0.5 bg-gradient-to-r from-red-700 via-red-500 to-red-700";
const FOCUS = "rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300";
const LINK = `inline-flex min-h-8 items-center text-sm leading-snug text-white/80 hover:text-white hover:underline ${FOCUS}`;
const SUMMARY = `flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-white/90 hover:text-white [&::-webkit-details-marker]:hidden ${FOCUS}`;

function FooterLinks({ links }: { links: FooterLink[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 sm:gap-x-5">
      {links.map(({ label, href }) => (
        <li key={href}>
          {href.startsWith("/") ? (
            <Link href={href} className={LINK}>{label}</Link>
          ) : (
            <a
              href={href}
              className={LINK}
              {...(href.startsWith("https:") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {label}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

type CategoryShortcut = {
  slug: string;
  displayName?: string;
  name: string;
  productCount: number;
};

function FooterDiscovery() {
  const [categoryLinks, setCategoryLinks] = useState(FALLBACK_CATEGORY_LINKS);

  useEffect(() => {
    const controller = new AbortController();
    async function loadCategories() {
      try {
        const response = await fetch(`${API_URL}/api/categories`, { signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        const categories: CategoryShortcut[] = data?.data?.categories ?? data?.categories ?? data?.data ?? [];
        if (!Array.isArray(categories)) return;

        const links = categories
          .filter((category) => category?.slug && (category.displayName || category.name) && category.productCount > 0)
          .sort((a, b) => b.productCount - a.productCount)
          .slice(0, 4)
          .map((category) => ({
            label: category.displayName || category.name,
            href: `/shop?category=${encodeURIComponent(category.slug)}`,
          }));
        if (!controller.signal.aborted && links.length) setCategoryLinks(links);
      } catch {
        // Keep the server-rendered shortcuts if the category catalogue is unavailable.
      }
    }
    void loadCategories();
    return () => controller.abort();
  }, []);

  const groups = [
    { title: "Shop", links: [...SHOP_TOP_LINKS, ...categoryLinks, ...SHOP_BOTTOM_LINKS] },
    { title: "Occasions", links: OCCASION_LINKS },
    { title: "Company", links: COMPANY_LINKS },
    { title: "More help", links: MORE_HELP_LINKS },
  ];

  return (
    <nav
      aria-label="More footer links"
      className="grid grid-cols-2 items-start gap-x-4 border-t border-white/15 py-1 md:grid-cols-4 md:gap-x-6 lg:grid-cols-[1.35fr_1fr_1fr_1fr]"
    >
      {groups.map(({ title, links }) => (
        <details key={title} className="group">
          <summary className={SUMMARY}>
            {title}
            <PiCaretDown size={14} aria-hidden="true" className="shrink-0 text-red-300 group-open:rotate-180" />
          </summary>
          <div className="pb-2">
            <FooterLinks links={links} />
          </div>
        </details>
      ))}
    </nav>
  );
}

function AgeNotice() {
  return (
    <p className="flex items-center gap-2 text-xs text-white/75">
      <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-red-400/60 px-1.5 text-xs font-semibold text-red-200">
        18+
      </span>
      <span className="text-xs">Drink responsibly.</span>
    </p>
  );
}

export const Footer = ({ mode = "home" }: { mode?: FooterMode }) => {
  const { tenant, isMainSite } = useTenant();

  // Tenant storefronts retain their own branding and footer layout.
  if (!isMainSite) {
    const displayName = tenant?.name || "DrinksHarbour";
    return (
      <footer className="bg-[#1A1A2E]">
        <div className={ACCENT} />
        <div className="container mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-white font-bold text-lg">{displayName}</span>
          <p className="text-xs text-white/35 text-center">
            © {new Date().getFullYear()} {displayName} · Powered by{" "}
            <Link href="/" className="text-red-400 hover:text-red-300 transition-colors">DrinksHarbour</Link>
            {" "}· 18+ only. Drink responsibly.
          </p>
          <div className="flex gap-3">
            {LEGAL_LINKS.map(l => (
              <Link key={l.href} href={l.href} className="text-xs text-white/35 hover:text-white/60 transition-colors">{l.label}</Link>
            ))}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="bg-[#1A1A2E] text-white">
      <div className={ACCENT} />
      <div className="container mx-auto px-4">
        {mode === "checkout" ? (
          <div className="flex flex-col items-start gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <nav aria-label="Checkout footer">
              <FooterLinks links={CHECKOUT_LINKS} />
            </nav>
            <AgeNotice />
          </div>
        ) : (
          <>
            {mode === "home" && (
              <div className="flex items-center justify-between gap-3 border-b border-white/15 py-2.5">
                <Link href="/" className={`inline-flex shrink-0 items-center ${FOCUS}`}>
                  <Image
                    src="/images/logo-full.png"
                    alt="DrinksHarbour"
                    width={2172}
                    height={724}
                    className="h-auto w-28 object-contain sm:w-36"
                    sizes="(min-width: 640px) 144px, 112px"
                  />
                </Link>
                <a
                  href="mailto:support@drinksharbour.com?subject=Newsletter%20opt-in"
                  className={`inline-flex min-h-10 items-center gap-2 text-sm font-medium leading-snug text-red-200 hover:text-white hover:underline ${FOCUS}`}
                >
                  <PiEnvelope aria-hidden="true" size={17} className="shrink-0" />
                  Email to join our newsletter
                </a>
              </div>
            )}
            <div className="flex flex-col gap-0.5 py-2 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
              <nav aria-label="Customer support">
                <FooterLinks links={mode === "home" ? HOME_SUPPORT_LINKS : SUPPORT_LINKS} />
              </nav>
              <nav aria-label="Legal">
                <FooterLinks links={LEGAL_LINKS} />
              </nav>
            </div>
            <FooterDiscovery />
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-white/15 py-2.5">
              <AgeNotice />
              {mode === "editorial" && <PreferredSourceButton />}
              <p className="text-xs text-white/65">© {new Date().getFullYear()} DrinksHarbour Technologies Ltd.</p>
            </div>
          </>
        )}
      </div>
    </footer>
  );
};

export default Footer;
