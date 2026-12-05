"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { TenantData } from "@/context/TenantContext";

interface HeaderLogoProps {
  tenant?: TenantData | null;
  isMainSite: boolean;
  variant: "default" | "transparent" | "dark";
  isScrolled: boolean;
}

export const HeaderLogo: React.FC<HeaderLogoProps> = ({
  tenant,
  isMainSite,
  variant,
  isScrolled,
}) => {
  const displayName = isMainSite
    ? "DrinksHarbour"
    : tenant?.name || "DrinksHarbour";

  const tenantLogoUrl = !isMainSite && tenant?.logo?.url ? tenant.logo.url : null;
  const tenantLogoAlt = tenant?.logo?.alt || displayName;

  return (
    <Link href="/" className="flex shrink-0 items-center" aria-label={isMainSite ? "DrinksHarbour home" : `${displayName} home`}>
      {tenantLogoUrl ? (
        <Image
          src={tenantLogoUrl}
          alt={tenantLogoAlt}
          width={160}
          height={48}
          className="h-8 md:h-10 lg:h-12 w-auto max-w-28 lg:max-w-40 object-contain"
          priority
        />
      ) : (
        <Image
          src="/images/logo-wordmark.png"
          alt="DrinksHarbour"
          width={2172}
          height={724}
          // Visible at every width — the audit flagged the brand missing from
          // the mobile header, where it used to be hidden behind the hamburger.
          className="h-auto w-24 sm:w-28 lg:w-36 xl:w-40 shrink-0 object-contain"
          sizes="(min-width: 1280px) 160px, (min-width: 1024px) 144px, (min-width: 640px) 112px, 96px"
          priority
        />
      )}
    </Link>
  );
};
