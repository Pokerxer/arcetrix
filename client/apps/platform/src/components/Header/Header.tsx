"use client";

import ShoppingLocationControl from '@/components/ShoppingLocation/ShoppingLocationControl';
import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Icon from "react-icons/pi";
import { HeaderLogo } from "./HeaderLogo";
import { HeaderNav } from "./HeaderNav";
import { HeaderSearch } from "./HeaderSearch";
import { ProcurementCount } from "@/components/Procurement/ProcurementActions";
import { HeaderActions } from "./HeaderActions";
import { MobileMenu } from "./MobileMenu";
import { AnnouncementBanner, FirstOrderPerkBanner } from "@/components/Banner";
import { useTenant } from "@/context/TenantContext";

interface HeaderProps {
  variant?: "default" | "transparent" | "dark";
  showAnnouncement?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  variant = "default",
  showAnnouncement = true,
}) => {
  const pathname = usePathname();
  // Product details already seed their own strip. Leave payment flows free of campaign chrome.
  const canShowCampaign = !/^\/(?:product(?:\/|$)|checkout(?:\/|$)|invoice(?:\/|$)|my-account\/pay(?:\/|$))/.test(pathname || '');
  const { tenant, isMainSite } = useTenant();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const getHeaderBg = () => {
    if (variant === "transparent") {
      return isScrolled
        ? "bg-white/95 backdrop-blur-lg shadow-md"
        : "bg-transparent";
    }
    if (variant === "dark") return "bg-[#1A1A2E]";
    return isScrolled ? "bg-white shadow-md" : "bg-white shadow-sm";
  };

  const getTextColor = () =>
    variant === "dark" || (variant === "transparent" && !isScrolled)
      ? "text-white"
      : "text-gray-800";

  // IA (audit item 12): the primary bar leads with the buying journey —
  // Shop → Categories → Deals → Delivery → Track Order. Occasions/gifting,
  // business and partner destinations demote into the "More" dropdown; the
  // footer keeps Blog/About. Routes unchanged, only prominence.
  const navLinks = isMainSite
    ? [
        { name: "Shop", href: "/shop" },
        { name: "Categories", href: "/categories", primary: true },
        { name: "Deals", href: "/deals", sale: true },
        { name: "Delivery", href: "/shipping-info", primary: true },
        { name: "Track Order", href: "/order-tracking", primary: true, exact: true },
        { name: "Occasions", href: "/occasions", exact: true },
        { name: "Send a gift", href: "/occasions/gifting" },
        { name: "Weddings", href: "/occasions/weddings" },
        { name: "Parties", href: "/occasions/house-parties" },
        { name: "For Business", href: "/business" },
        { name: "Venues", href: "/venues" },
        { name: "Brands", href: "/brands" },
        { name: "New Arrivals", href: "/new-arrivals" },
        { name: "Vendors", href: "/vendors" },
      ]
    : [
        { name: "Shop", href: "/shop" },
        { name: "Menu", href: "/menu" },
        { name: "About", href: "/about" },
        { name: "Contact", href: "/contact" },
      ];

  return (
    <>
      <header
        className={`sticky top-0 z-50 transition-all duration-300 ${getHeaderBg()}`}
      >
        {/* Red accent line at top */}
        <div className="h-0.5 bg-gradient-to-r from-red-600 via-orange-400 to-red-600" />

        <div className="py-3">
          <div className="container mx-auto px-4">
            <div className="flex items-center gap-2 xl:gap-3">

              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileMenuOpen(true)}
                className={`lg:hidden p-2 rounded-lg transition-colors hover:bg-gray-100 ${getTextColor()}`}
              >
                <Icon.PiList size={22} />
              </button>

              {/* Logo — compact wordmark stays visible on mobile so the brand
                  is never hidden behind the hamburger; search shrinks around it. */}
              <div className="shrink-0">
                <HeaderLogo
                  tenant={tenant}
                  isMainSite={isMainSite}
                  variant={variant}
                  isScrolled={isScrolled}
                />
              </div>

              {/* Nav — desktop */}
              <HeaderNav
                navLinks={navLinks}
                variant={variant}
                getTextColor={getTextColor}
                pathname={pathname}
              />

              {/* Search — grows to fill space */}
              <HeaderSearch variant={variant} />
              {isMainSite && <div className="shrink-0"><ShoppingLocationControl compact /></div>}

              {isMainSite && <ProcurementCount className="lg:hidden" dark={variant === "dark"} />}

              {/* Actions — desktop */}
              <HeaderActions
                variant={variant}
                getTextColor={getTextColor}
                tenant={tenant}
              />


            </div>
          </div>
        </div>

        {/* Bottom border */}
        <div className={`h-px ${variant === "dark" ? "bg-white/10" : "bg-gray-100"}`} />
      </header>

      {showAnnouncement && canShowCampaign && (
        <AnnouncementBanner placement="header" layout="static" variant="promo" showDefaults={false} />
      )}

      {/* Only show a claimable offer; no replacement strip for hidden states. */}
      <FirstOrderPerkBanner variant="bar" returnTo="/cart" />

      <MobileMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        navLinks={navLinks}
        isMainSite={isMainSite}
        tenant={tenant}
      />
    </>
  );
};

export default Header;
