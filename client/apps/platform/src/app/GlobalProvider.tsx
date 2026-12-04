import { ShoppingLocationProvider } from '@/context/ShoppingLocationContext';
import React from "react";
import { AuthProvider } from "@/context/AuthContext";
import { ProcurementProvider } from "@/context/ProcurementContext";
import { CartProvider } from "@/context/CartContext";
import { ModalCartProvider } from "@/context/ModalCartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import { ModalWishlistProvider } from "@/context/ModalWishlistContext";
import { CompareProvider } from "@/context/CompareContext";
import { ModalCompareProvider } from "@/context/ModalCompareContext";
import { ModalSearchProvider, ModalSearchUIProvider } from "@/context/ModalSearchContext";
import { ModalQuickviewProvider } from "@/context/ModalQuickviewContext";
import { TenantProvider } from "@/context/TenantContext";
import { FirstOrderPerkProvider } from "@/context/FirstOrderPerkContext";
import { AccountShopInterestProvider } from '@/context/AccountShopInterests';

const GlobalProvider: React.FC<{
  children: React.ReactNode;
  marketplace: boolean;
}> = ({ children, marketplace }) => {
  return (
    <AuthProvider>
    <AccountShopInterestProvider marketplace={marketplace}>
      <ShoppingLocationProvider>
      <TenantProvider>
        <ProcurementProvider marketplace={marketplace}>
        {/* Reads auth state, so it must sit inside AuthProvider. */}
        <FirstOrderPerkProvider>
        <CartProvider>
          <ModalCartProvider>
            <WishlistProvider>
              <ModalWishlistProvider>
                <CompareProvider>
                  <ModalCompareProvider>
                    <ModalSearchUIProvider>
                      <ModalSearchProvider>
                      <ModalQuickviewProvider>
                        {children}
                      </ModalQuickviewProvider>
                      </ModalSearchProvider>
                    </ModalSearchUIProvider>
                    </ModalCompareProvider>
                </CompareProvider>
              </ModalWishlistProvider>
            </WishlistProvider>
          </ModalCartProvider>
        </CartProvider>
        </FirstOrderPerkProvider>
        </ProcurementProvider>
      </TenantProvider>
      </ShoppingLocationProvider>
    </AccountShopInterestProvider>
    </AuthProvider>
  );
};

export default GlobalProvider;
