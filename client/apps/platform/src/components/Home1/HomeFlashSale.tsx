import FlashSale from './FlashSale';
import { getHomeSaleProducts } from './home-server-data';

// Independent from blog/recommendation/featured requests. Render the full,
// sale seed on the server; a successful empty result is complete. Include all
// promotion types, not only offers explicitly tagged flash_sale.
//
// Audit item 5 (mobile homepage): when NO active sale/promo exists, the
// section must not occupy homepage space — FlashSale renders nothing once the
// seed is complete and empty (the `showEmptyState` strip stays available for
// flash-only callers, so the feature itself is untouched).
export default async function HomeFlashSale() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;
  try {
    const products = await getHomeSaleProducts(apiUrl);
    return <FlashSale initialProducts={products} initialProductsComplete flashOnly={false} />;
  } catch {
    // Server failure: let the client loader retry, then collapse to nothing
    // if it also comes back empty (never an "inactive sale" placeholder).
    return <FlashSale flashOnly={false} />;
  }
}
