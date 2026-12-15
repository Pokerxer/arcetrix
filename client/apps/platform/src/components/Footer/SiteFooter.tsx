'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useTenant } from '@/context/TenantContext';
import Footer from './Footer';
import { storefrontFooterMode } from './footer-mode';

const FooterPlacementBanner = dynamic(() => import('@/components/Banner/PlacementBanner'));

export default function SiteFooter() {
  const { isMainSite } = useTenant();
  const mode = storefrontFooterMode(usePathname());

  return (
    <>
      {(!isMainSite || mode === 'home') && (
        <div className="container mx-auto px-4 py-4 empty:hidden">
          <FooterPlacementBanner placement="footer" variant="footer" limit={1} />
        </div>
      )}
      <Footer mode={mode} />
    </>
  );
}
